import React, { createContext, useState, useContext, useCallback, useRef } from 'react';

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
  const addQueryToHistory = useCallback((query, description = '') => {
    if (currentHistoryId) {
      setHistory(prev => prev.map(item => {
        if (item.id === currentHistoryId) {
          return {
            ...item,
            queries: [...item.queries, { query, description, timestamp: new Date().toISOString() }],
            lastModified: new Date().toISOString()
          };
        }
        return item;
      }));
    }
  }, [currentHistoryId]);

  // Load a history item
  const loadHistoryItem = useCallback((historyId) => {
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
      setActiveTab('query');
    }
  }, [history]);

  // Start a new chat (reset current state)
  const startNewChat = useCallback(() => {
    setDatabaseCode('');
    setSchema({ tables: [], relationships: [] });
    setIsFinalized(false);
    setFinalizedSchema('');
    setGeneratedQueries('');
    setCurrentHistoryId(null);
    setActiveTab('diagram');
  }, []);

  // Extract database name from SQL
  const extractDatabaseName = useCallback((sql) => {
    const match = sql.match(/CREATE\s+DATABASE\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)/i);
    return match ? match[1] : 'Untitled Database';
  }, []);

  // Finalize the database schema
  const finalizeDatabaseSchema = useCallback(() => {
    if (databaseCode && !isFinalized) {
      const dbName = extractDatabaseName(databaseCode);
      const timestamp = new Date().toISOString();
      const newHistoryItem = {
        id: Date.now(),
        name: dbName,
        schema: databaseCode,
        queries: [],
        createdAt: timestamp,
        lastModified: timestamp
      };

      setHistory(prev => [newHistoryItem, ...prev]);
      setCurrentHistoryId(newHistoryItem.id);
      setFinalizedSchema(databaseCode);
      setIsFinalized(true);
      setActiveTab('query');
    }
  }, [databaseCode, isFinalized, extractDatabaseName]);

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
    loadHistoryItem,
    startNewChat,
    registerInstructionHandler,
    sendInstructionFromDiagram
  }), [
    databaseCode, updateDatabaseCode, schema, activeTab, isFinalized,
    finalizedSchema, finalizeDatabaseSchema, generatedQueries, history,
    currentHistoryId, addQueryToHistory, loadHistoryItem, startNewChat,
    registerInstructionHandler, sendInstructionFromDiagram
  ]);

  return (
    <DatabaseContext.Provider value={value}>
      {children}
    </DatabaseContext.Provider>
  );
};

// Custom hook for using the database context
export const useDatabaseContext = () => useContext(DatabaseContext);