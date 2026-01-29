import React, { createContext, useState, useContext, useCallback, useRef, useEffect } from 'react';
import { db } from '../firebase';
import { collection, addDoc, query, orderBy, getDocs, doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { useAuth } from './AuthContext';

// Create a context for the database code and schema
export const DatabaseContext = createContext();

// Format SQL keywords to lowercase for consistency
function formatSQLToLowercase(sql) {
  if (!sql) return sql;

  const keywords = [
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER',
    'DROP', 'TABLE', 'DATABASE', 'INDEX', 'VIEW', 'TRIGGER', 'PROCEDURE',
    'FUNCTION', 'BEGIN', 'END', 'IF', 'ELSE', 'THEN', 'CASE', 'WHEN',
    'JOIN', 'INNER', 'LEFT', 'RIGHT', 'OUTER', 'ON', 'AS', 'AND', 'OR',
    'NOT', 'NULL', 'TRUE', 'FALSE', 'IN', 'EXISTS', 'BETWEEN', 'LIKE',
    'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT', 'OFFSET', 'DISTINCT',
    'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'PRIMARY', 'KEY', 'FOREIGN',
    'REFERENCES', 'CONSTRAINT', 'UNIQUE', 'CHECK', 'DEFAULT', 'AUTO_INCREMENT',
    'VARCHAR', 'INT', 'INTEGER', 'TEXT', 'BLOB', 'DATE', 'DATETIME',
    'TIMESTAMP', 'BOOLEAN', 'DECIMAL', 'FLOAT', 'DOUBLE', 'CHAR',
    'CASCADE', 'RESTRICT', 'SET', 'VALUES', 'INTO', 'RETURNING', 'ADD',
    'AUTOINCREMENT', 'IDENTITY', 'SMALLINT', 'BIGINT', 'REAL', 'NUMERIC'
  ];

  let result = sql;
  keywords.forEach(keyword => {
    // Use word boundaries to match whole words only, replace with lowercase
    const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
    result = result.replace(regex, keyword.toLowerCase());
  });

  return result;
}

// Simple parser for CREATE TABLE relationships (logic from earlier)
function parseDDL(sql) {
  const tables = [];
  const relationships = [];

  // Find all CREATE TABLE statements
  const createTableRegex = /create\s+table\s+(\w+)\s*\(([\s\S]*?)\);/gi;
  let tableMatch;
  while ((tableMatch = createTableRegex.exec(sql)) !== null) {
    const [, tableName, body] = tableMatch;
    const columns = [];
    const lines = body.split(",").map(l => l.trim()).filter(Boolean);

    lines.forEach(line => {
      // Column definition
      const colMatch = /^(\w+)\s+([\w()]+)(.*)$/i.exec(line);
      if (colMatch) {
        const [, colName, colType, constraints] = colMatch;
        columns.push({
          name: colName,
          type: colType,
          pk: /primary\s+key/i.test(constraints),
          unique: /unique/i.test(constraints),
          nullable: !/not\s+null/i.test(constraints),
          identity: /identity/i.test(constraints)
        });
      }

      // Inline FK
      const fkMatch = /foreign\s+key\s*\((\w+)\)\s+references\s+(\w+)\s*\((\w+)\)/i.exec(line);
      if (fkMatch) {
        const [, fromCol, parentTable, parentCol] = fkMatch;
        relationships.push({
          from: `${tableName}.${fromCol}`,
          to: `${parentTable}.${parentCol}`
        });
      }
    });

    tables.push({ name: tableName, columns });
  }

  // Table-level FK constraints (after columns)
  const fkTableLevelRegex = /alter\s+table\s+(\w+)\s+add\s+constraint\s+\w+\s+foreign\s+key\s*\((\w+)\)\s+references\s+(\w+)\s*\((\w+)\)/gi;
  let fkMatch;
  while ((fkMatch = fkTableLevelRegex.exec(sql)) !== null) {
    const [, childTable, childCol, parentTable, parentCol] = fkMatch;
    relationships.push({
      from: `${childTable}.${childCol}`,
      to: `${parentTable}.${parentCol}`
    });
  }

  return { tables, relationships };
}

// Create a provider component
export const DatabaseProvider = ({ children }) => {
  const { user } = useAuth();
  const [databaseCode, setDatabaseCode] = useState('');
  const [schema, setSchema] = useState({ tables: [], relationships: [] });
  const [activeTab, setActiveTab] = useState('diagram');

  // Finalized DB state
  const [isFinalized, setIsFinalized] = useState(false);
  const [finalizedSchema, setFinalizedSchema] = useState('');
  const [generatedQueries, setGeneratedQueries] = useState('');

  // History state - stores all finalized databases
  const [history, setHistory] = useState([]);
  const [currentHistoryId, setCurrentHistoryId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);

  // Bridge so DiagramSection can prefill ChatBox input
  const instructionHandlerRef = useRef(null);

  // Function to update database code and parse schema
  const updateDatabaseCode = useCallback((code) => {
    // Format SQL keywords to lowercase for consistency
    const formattedCode = formatSQLToLowercase(code);
    setDatabaseCode(formattedCode);

    // Don't auto-parse here since ChatBox already parses with parseSQLToSchemaAndRelations
    // and calls updateDatabaseSchema separately
    setActiveTab('diagram');
  }, []);

  // allow ChatBox to register a handler that can prefill its input
  const registerInstructionHandler = useCallback((handler) => {
    instructionHandlerRef.current = handler; // Store the handler function in ref
  }, []);

  // allow DiagramSection to send natural language instruction to ChatBox
  const sendInstructionFromDiagram = useCallback(async (instruction) => {
    if (instructionHandlerRef.current) {
      await instructionHandlerRef.current(instruction); // Call the registered handler
    }
  }, []);

  // Add query to current history item
  const addQueryToHistory = useCallback(async (query, description = '') => {
    if (currentHistoryId) {
      const newQuery = { query, description, timestamp: new Date().toISOString() };
      const lastModified = new Date().toISOString();

      // Update local state
      setHistory(prev => prev.map(item => {
        if (item.id === currentHistoryId) {
          return {
            ...item,
            queries: [...item.queries, newQuery],
            lastModified
          };
        }
        return item;
      }));

      // Save to Firestore if user is authenticated
      if (user) {
        try {
          const historyDocRef = doc(db, 'users', user.uid, 'history', String(currentHistoryId));
          const currentItem = history.find(item => item.id === currentHistoryId);
          if (currentItem) {
            await updateDoc(historyDocRef, {
              queries: [...currentItem.queries, newQuery],
              lastModified
            });
          }
        } catch (error) {
          if (error.code !== 'unavailable' && !error.message?.includes('ERR_BLOCKED')) {
            console.warn('Query save skipped:', error.message);
          }
        }
      }
    }
  }, [currentHistoryId, user, history]);

  // Update the schema for the current history item (used when migrations change schema after finalization)
  const updateHistorySchema = useCallback(async (newSchema) => {
    if (!currentHistoryId) {
      setFinalizedSchema(newSchema);
      return;
    }

    const lastModified = new Date().toISOString();

    // Update local history state
    setHistory(prev => prev.map(item => {
      if (item.id === currentHistoryId) {
        return {
          ...item,
          schema: newSchema,
          lastModified
        };
      }
      return item;
    }));

    // Keep finalized schema in sync
    setFinalizedSchema(newSchema);

    // Persist to Firestore if user is authenticated
    if (user) {
      try {
        const historyDocRef = doc(db, 'users', user.uid, 'history', String(currentHistoryId));
        await updateDoc(historyDocRef, {
          schema: newSchema,
          lastModified
        });
      } catch (error) {
        if (error.code !== 'unavailable' && !error.message?.includes('ERR_BLOCKED')) {
          console.warn('Schema update skipped:', error.message);
        }
      }
    }
  }, [currentHistoryId, user]);

  // Save chat message to Firestore - batched for efficiency
  const saveChatMessage = useCallback(async (message) => {
    if (!user || !currentHistoryId) return;

    try {
      // Use a batched write with a slight delay to group rapid messages
      const chatRef = collection(db, 'users', user.uid, 'history', String(currentHistoryId), 'messages');
      await addDoc(chatRef, {
        role: message.role,
        text: message.text,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      // Silently fail if Firestore is blocked or unavailable
      if (error.code !== 'unavailable' && !error.message?.includes('ERR_BLOCKED')) {
        console.warn('Message save skipped:', error.message);
      }
    }
  }, [user, currentHistoryId]);

  // Load chat messages from Firestore
  const loadChatMessages = useCallback(async (historyId) => {
    if (!user) return [];

    try {
      const messagesRef = collection(db, 'users', user.uid, 'history', String(historyId), 'messages');
      const q = query(messagesRef, orderBy('timestamp', 'asc'));
      const querySnapshot = await getDocs(q);
      const messages = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        messages.push({ role: data.role, text: data.text });
      });
      return messages;
    } catch (error) {
      console.error('Error loading chat messages:', error);
      return [];
    }
  }, [user]);

  // Load a history item
  const loadHistoryItem = useCallback(async (historyId) => {
    const item = history.find(h => h.id === historyId);
    if (item) {
      const formattedCode = formatSQLToLowercase(item.schema);
      setDatabaseCode(formattedCode);
      setFinalizedSchema(item.schema);
      setIsFinalized(true);
      setCurrentHistoryId(historyId);
      // Parse and update schema to redraw diagram
      const parsed = parseDDL(formattedCode);
      setSchema(parsed);
      // Load the last query if exists
      if (item.queries.length > 0) {
        setGeneratedQueries(item.queries[item.queries.length - 1].query);
      }
      // Load chat messages
      const messages = await loadChatMessages(historyId);
      setChatMessages(messages);
      setActiveTab('diagram');
    }
  }, [history, loadChatMessages]);

  // Delete a history item
  const deleteHistoryItem = useCallback(async (historyId) => {
    // Remove from local state
    setHistory(prev => prev.filter(item => item.id !== historyId));

    // If this is the currently active history, start a new chat
    if (currentHistoryId === historyId) {
      setDatabaseCode('');
      setSchema({ tables: [], relationships: [] });
      setIsFinalized(false);
      setFinalizedSchema('');
      setGeneratedQueries('');
      setCurrentHistoryId(null);
      setChatMessages([]);
      setActiveTab('diagram');
    }

    // Delete from Firestore if user is authenticated
    if (user) {
      try {
        const historyDocRef = doc(db, 'users', user.uid, 'history', String(historyId));

        // First, delete all messages in the subcollection to avoid orphaned documents
        const messagesRef = collection(db, 'users', user.uid, 'history', String(historyId), 'messages');
        const messagesSnapshot = await getDocs(messagesRef);

        // Delete each message document
        const deletePromises = messagesSnapshot.docs.map(messageDoc =>
          deleteDoc(messageDoc.ref)
        );
        await Promise.all(deletePromises);

        // Then delete the history document itself
        await deleteDoc(historyDocRef);
      } catch (error) {
        console.warn('History delete failed:', error.message);
      }
    }
  }, [user, currentHistoryId]);

  // Rename a history item
  const renameHistoryItem = useCallback(async (historyId, newName) => {
    // Update local state
    setHistory(prev => prev.map(item =>
      item.id === historyId ? { ...item, name: newName } : item
    ));

    // Update in Firestore if user is authenticated
    if (user) {
      try {
        const historyDocRef = doc(db, 'users', user.uid, 'history', String(historyId));
        await updateDoc(historyDocRef, { name: newName });
      } catch (error) {
        console.warn('History rename failed:', error.message);
      }
    }
  }, [user]);

  // Start a new chat (reset current state)
  const startNewChat = useCallback(() => {
    setDatabaseCode('');
    setSchema({ tables: [], relationships: [] });
    setIsFinalized(false);
    setFinalizedSchema('');
    setGeneratedQueries('');
    setCurrentHistoryId(null);
    setChatMessages([]);
    setActiveTab('diagram');
  }, []);

  // Unfinalize the database to allow editing
  const unfinalizeDatabase = useCallback(() => {
    setIsFinalized(false);
    setActiveTab('diagram');
  }, []);

  // Extract database name from SQL
  const extractDatabaseName = useCallback((sql) => {
    const match = sql.match(/CREATE\s+DATABASE\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)/i);
    return match ? match[1] : 'Untitled Database';
  }, []);

  // Finalize the database schema
  const finalizeDatabaseSchema = useCallback(async () => {
    if (databaseCode && !isFinalized) {
      const dbName = extractDatabaseName(databaseCode);
      const timestamp = new Date().toISOString();
      const newHistoryId = Date.now();
      const newHistoryItem = {
        id: newHistoryId,
        name: dbName,
        schema: databaseCode,
        queries: [],
        createdAt: timestamp,
        lastModified: timestamp
      };

      // Save to Firestore only if user is authenticated
      if (user) {
        try {
          // Use the historyId as document ID for easier reference
          const historyDocRef = doc(db, 'users', user.uid, 'history', String(newHistoryId));
          await setDoc(historyDocRef, newHistoryItem);

          // Save all existing chat messages in a single batch operation
          if (chatMessages.length > 0) {
            const messagesRef = collection(db, 'users', user.uid, 'history', String(newHistoryId), 'messages');
            // Batch save to reduce Firebase requests
            const savePromises = chatMessages.map((msg, index) =>
              addDoc(messagesRef, {
                role: msg.role,
                text: msg.text,
                timestamp: new Date(Date.now() - (chatMessages.length - index)).toISOString(),
                order: index
              })
            );
            await Promise.all(savePromises);
          }
        } catch (error) {
          console.warn('History save skipped:', error.message);
        }
      }

      setHistory(prev => [newHistoryItem, ...prev]);
      setCurrentHistoryId(newHistoryId);
      setFinalizedSchema(databaseCode);
      setIsFinalized(true);
      setActiveTab('query');
    }
  }, [databaseCode, isFinalized, extractDatabaseName, user, chatMessages]);

  // Load history from Firestore when user logs in
  useEffect(() => {
    const loadHistoryFromFirestore = async () => {
      if (!user) {
        // Clear all state when user logs out to ensure fresh start on next login
        setHistory([]);
        setCurrentHistoryId(null);
        setChatMessages([]);
        setDatabaseCode('');
        setSchema({ tables: [], relationships: [] });
        setIsFinalized(false);
        setFinalizedSchema('');
        setGeneratedQueries('');
        setActiveTab('diagram');
        return;
      }

      try {
        const historyRef = collection(db, 'users', user.uid, 'history');
        const q = query(historyRef, orderBy('createdAt', 'desc'));
        const snapshot = await getDocs(q);

        const loadedHistory = snapshot.docs.map(doc => ({
          id: parseInt(doc.id),
          ...doc.data()
        }));

        setHistory(loadedHistory);
      } catch (error) {
        if (error.code !== 'unavailable' && !error.message?.includes('ERR_BLOCKED')) {
          console.warn('History load failed:', error.message);
        }
      }
    };

    loadHistoryFromFirestore();
  }, [user]);

  const value = React.useMemo(() => ({
    databaseCode,
    updateDatabaseCode,
    schema,
    updateDatabaseSchema: setSchema,
    activeTab,
    setActiveTab,
    isFinalized,
    finalizedSchema,
    finalizeDatabaseSchema,
    generatedQueries,
    setGeneratedQueries,
    history,
    currentHistoryId,
    addQueryToHistory,
    updateHistorySchema,
    loadHistoryItem,
    deleteHistoryItem,
    renameHistoryItem,
    startNewChat,
    unfinalizeDatabase,
    registerInstructionHandler,
    sendInstructionFromDiagram,
    chatMessages,
    setChatMessages,
    saveChatMessage
  }), [
    databaseCode, updateDatabaseCode, schema, activeTab, isFinalized,
    finalizedSchema, finalizeDatabaseSchema, generatedQueries, history,
    currentHistoryId, addQueryToHistory, updateHistorySchema, loadHistoryItem, deleteHistoryItem,
    renameHistoryItem, startNewChat, unfinalizeDatabase, registerInstructionHandler,
    sendInstructionFromDiagram, chatMessages, saveChatMessage
  ]);

  return (
    <DatabaseContext.Provider value={value}>
      {children}
    </DatabaseContext.Provider>
  );
};

// Custom hook for using the database context
export const useDatabaseContext = () => useContext(DatabaseContext);