import React, { createContext, useState, useContext, useCallback } from 'react';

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

  // NEW: bridge so DiagramSection can prefill ChatBox input
  const [instructionHandler, setInstructionHandler] = useState(null);

  // Function to update database code and parse schema
  const updateDatabaseCode = (code) => {
    // Format SQL keywords to lowercase for consistency
    const formattedCode = formatSQLToLowercase(code);
    setDatabaseCode(formattedCode);

    // Don't auto-parse here since ChatBox already parses with parseSQLToSchemaAndRelations
    // and calls updateDatabaseSchema separately
    setActiveTab('diagram');
  };

  // NEW: allow ChatBox to register a handler that can prefill its input
  const registerInstructionHandler = useCallback((handler) => {
    setInstructionHandler(() => handler); // Store the handler function
  }, []);

  // NEW: allow DiagramSection to send natural language instruction to ChatBox
  const sendInstructionFromDiagram = useCallback(async (instruction) => {
    if (instructionHandler) {
      await instructionHandler(instruction); // Call the registered handler with the instruction
    }
  }, [instructionHandler]);

  // Finalize the database schema
  const finalizeDatabaseSchema = useCallback(() => {
    if (databaseCode && !isFinalized) {
      setFinalizedSchema(databaseCode);
      setIsFinalized(true);
      setActiveTab('query');
    }
  }, [databaseCode, isFinalized]);

  return (
    <DatabaseContext.Provider value={{
      databaseCode,
      updateDatabaseCode,
      schema,
      updateDatabaseSchema: setSchema, // in case you want to set manually
      activeTab,
      setActiveTab,
      // Finalized DB state
      isFinalized,
      finalizedSchema,
      finalizeDatabaseSchema,
      generatedQueries,
      setGeneratedQueries,
      // NEW exposed bridge APIs:
      registerInstructionHandler,
      sendInstructionFromDiagram
    }}>
      {children}
    </DatabaseContext.Provider>
  );
};

// Custom hook for using the database context
export const useDatabaseContext = () => useContext(DatabaseContext);