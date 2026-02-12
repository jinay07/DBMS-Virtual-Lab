import React, { createContext, useState, useContext, useCallback, useRef, useEffect } from 'react';
import { db } from '../firebase';
import { collection, addDoc, query, orderBy, getDocs, doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { useAuth } from './AuthContext';
import SQLExecutor from '../utils/sqlExecutor';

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

// Create a provider component
export const DatabaseProvider = ({ children }) => {
  const { user } = useAuth();
  const [databaseCode, setDatabaseCode] = useState('');
  const [schema, setSchema] = useState({ tables: [], relationships: [] });
  const [activeTab, setActiveTab] = useState('diagram');
  const [migrationErrors, setMigrationErrors] = useState([]);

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

  // SQL executor instance
  const sqlExecutorRef = useRef(new SQLExecutor());

  // Execute migration SQL and update schema whenever databaseCode changes
  useEffect(() => {
    const executor = sqlExecutorRef.current;

    if (databaseCode && databaseCode.trim()) {
      const result = executor.execute(databaseCode);
      setSchema(result.schema);
      setMigrationErrors(result.errors);
    } else {
      setSchema({ tables: [], relationships: [] });
      setMigrationErrors([]);
    }
  }, [databaseCode]);

  // Dry-run validate SQL execution (for testing chat output before applying)
  const validateMigration = useCallback((newSQL) => {
    // Cannot dry run if we don't know the current state context.
    // If not finalized, current state is databaseCode.
    // If finalized, current state is finalizedSchema (base) + newSQL (migration).

    const currentCode = isFinalized ? finalizedSchema : databaseCode;
    const testCode = isFinalized
      ? (currentCode ? `${currentCode}\n\n${newSQL}` : newSQL)
      : newSQL;

    // We use a temporary executor to avoid polluting the main state
    const tempExecutor = new SQLExecutor();
    const result = tempExecutor.execute(testCode);

    return {
      success: result.errors.length === 0,
      errors: result.errors.map(e => e.message || e.error).join('; '),
      rawErrors: result.errors
    };
  }, [databaseCode, isFinalized, finalizedSchema]);

  // Get schema metadata as text for AI context
  // This allows AI to see all constraint names (including auto-generated ones)
  const getSchemaMetadataText = useCallback(() => {
    if (!isFinalized || !finalizedSchema) {
      return '';
    }

    // Execute the finalized schema to get the current state
    const tempExecutor = new SQLExecutor();
    tempExecutor.execute(finalizedSchema);

    // Return the formatted metadata text
    return tempExecutor.getSchemaMetadataText();
  }, [isFinalized, finalizedSchema]);

  // Function to update database code and parse schema
  const updateDatabaseCode = useCallback((code) => {
    // Format SQL keywords to lowercase for consistency
    const formattedCode = formatSQLToLowercase(code);
    setDatabaseCode(formattedCode);
    // Schema will be automatically parsed and updated by useEffect when databaseCode changes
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
      // Schema will be parsed automatically by useEffect when databaseCode changes
      // Load last query if exists, otherwise reset to empty
      if (item.queries.length > 0) {
        setGeneratedQueries(item.queries[item.queries.length - 1].query);
      } else {
        setGeneratedQueries('');
      }
      // Load chat messages
      const messages = await loadChatMessages(historyId);
      setChatMessages(messages);
      setActiveTab('diagram');
    }
  }, [history, loadChatMessages]);

  // Delete a history item
  const deleteHistoryItem = useCallback(async (historyId) => {
    // Delete from Firestore FIRST if user is authenticated
    if (user) {
      try {
        const historyDocRef = doc(db, 'users', user.uid, 'history', String(historyId));

        // First, delete all messages in the subcollection to avoid orphaned documents
        const messagesRef = collection(db, 'users', user.uid, 'history', String(historyId), 'messages');
        const messagesSnapshot = await getDocs(messagesRef);

        // Delete each message document
        if (messagesSnapshot.docs.length > 0) {
          const deletePromises = messagesSnapshot.docs.map(messageDoc =>
            deleteDoc(messageDoc.ref)
          );
          await Promise.all(deletePromises);
        }

        // Then delete the history document itself
        await deleteDoc(historyDocRef);
      } catch (error) {
        // Re-throw the error so the caller knows deletion failed
        throw new Error(`Failed to delete chat: ${error.message}`);
      }
    }

    // Only update local state after successful Firestore deletion (or if no user)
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
    }
  }, [user, currentHistoryId]);

  // Rename a history item
  const renameHistoryItem = useCallback(async (historyId, newName) => {
    const lastModified = new Date().toISOString();
    // Update local state
    setHistory(prev => prev.map(item =>
      item.id === historyId ? { ...item, name: newName, lastModified } : item
    ));

    // Update in Firestore if user is authenticated
    if (user) {
      try {
        const historyDocRef = doc(db, 'users', user.uid, 'history', String(historyId));
        await updateDoc(historyDocRef, { name: newName, lastModified });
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
      setActiveTab('diagram');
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
    saveChatMessage,
    migrationErrors,
    validateMigration,
    getSchemaMetadataText
  }), [
    databaseCode, updateDatabaseCode, schema, activeTab, isFinalized,
    finalizedSchema, finalizeDatabaseSchema, generatedQueries, history,
    currentHistoryId, addQueryToHistory, updateHistorySchema, loadHistoryItem, deleteHistoryItem,
    renameHistoryItem, startNewChat, unfinalizeDatabase, registerInstructionHandler,
    sendInstructionFromDiagram, chatMessages, saveChatMessage, migrationErrors, validateMigration,
    getSchemaMetadataText
  ]);

  return (
    <DatabaseContext.Provider value={value}>
      {children}
    </DatabaseContext.Provider>
  );
};

// Custom hook for using the database context
export const useDatabaseContext = () => useContext(DatabaseContext);