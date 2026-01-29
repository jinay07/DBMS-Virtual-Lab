import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useDatabaseContext } from '../context/DatabaseContext';
import { getApiKey } from '../utils/apiKeyStore'
import { useLocation } from 'react-router-dom';
import ApiKeyInlineButton from './ApiKeyInlineButton';
import CodeBlock from './CodeBlock';
import '../styles/ChatBox.css';

const ChatBox = () => {
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const {
    updateDatabaseCode,
    updateDatabaseSchema,
    registerInstructionHandler,
    isFinalized,
    finalizedSchema,
    setGeneratedQueries,
    addQueryToHistory,
    updateHistorySchema,
    currentHistoryId,
    chatMessages,
    setChatMessages,
    saveChatMessage
  } = useDatabaseContext();
  const textareaRef = useRef(null);
  const formRef = useRef(null);
  const chatContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const [apiKey, setApiKey] = useState(() => getApiKey() ?? "");
  const [hasContent, setHasContent] = useState(false);
  const headerRef = useRef(null);
  const optionsRef = useRef(null);
  const geminiStatusRef = useRef(null);
  const location = useLocation();

  // Chat messages are now managed by DatabaseContext and loaded from Firestore
  // No need to clear chat when switching histories

  useEffect(() => {
    if (location.state?.initialPrompt) {
      setMessage(location.state.initialPrompt);
      // Optional: Clear state so it doesn't persist if we navigate back and forth? 
      // React Router state persists on refresh, but usually good to clear strictly if we only want it once.
      // But clearing location state is hard without navigating again. 
      // We can just rely on this effect running only on mount/location change.

      // Focus the textarea
      if (textareaRef.current) {
        textareaRef.current.focus();
      }

      // Clear the state from history to prevent re-populating on refresh if desired, 
      // but for now let's just leave it as handled.
      window.history.replaceState({}, document.title)
    }
  }, [location.state]);

  useEffect(() => {
    if (!apiKey) return;

    // wait for DOM to paint before measuring
    requestAnimationFrame(() => {
      autoResize();
    });
  }, [apiKey]);


  // Keep only CREATE* statements from a SQL script
  const filterToCreateOnly = (sql) => {
    if (!sql) return '';
    const parts = sql
      .split(/;\s*/)
      .map(s => s.trim())
      .filter(Boolean);
    // Keep CREATE DATABASE, USE, and CREATE TABLE statements
    const createOnly = parts.filter(stmt =>
      /^CREATE\b/i.test(stmt) || /^USE\b/i.test(stmt)
    );
    return createOnly.length ? createOnly.map(s => s.endsWith(';') ? s : s + ';').join('\n\n') : '';
  };

  // Split SQL into migration (DDL) vs query (DML/SELECT) statements
  const splitAndClassifySQL = (sql) => {
    if (!sql) return { migrationSQL: '', querySQL: '' };

    // Split on semicolons not inside quotes (simple heuristic)
    const parts = sql
      .split(/;\s*(?=(?:[^'"]|'[^']*'|"[^"]*")*$)/)
      .map(s => s.trim())
      .filter(Boolean);

    const migration = [];
    const queries = [];

    parts.forEach(stmt => {
      const upper = stmt.toUpperCase();
      const normalized = stmt.endsWith(';') ? stmt : stmt + ';';

      // DDL / schema-changing statements → migration
      if (
        /^CREATE\s+/i.test(stmt) ||  // CREATE TABLE / VIEW / INDEX / DATABASE...
        /^ALTER\s+/i.test(stmt) ||
        /^DROP\s+/i.test(stmt) ||
        /^TRUNCATE\s+/i.test(stmt)
      ) {
        migration.push(normalized);
      } else {
        // Everything else (SELECT/INSERT/UPDATE/DELETE/… ) → query
        queries.push(normalized);
      }
    });

    return {
      migrationSQL: migration.join('\n\n'),
      querySQL: queries.join('\n\n'),
    };
  };

  // Extract SQL code from response
  const extractSQLCode = useCallback((text, filterCreate = true) => {
    const sqlRegex = /```(?:sql)?\s*([\s\S]*?)\s*```/g;
    const sqlMatches = [];
    let match;

    while ((match = sqlRegex.exec(text)) !== null) {
      sqlMatches.push(match[1]);
    }

    if (sqlMatches.length === 0) {
      const codeBlockRegex = /```\s*([\s\S]*?)\s*```/g;
      while ((match = codeBlockRegex.exec(text)) !== null) {
        if (match[1].includes('CREATE TABLE') ||
          match[1].includes('ALTER TABLE') ||
          match[1].includes('INSERT INTO') ||
          match[1].includes('SELECT ')) {
          sqlMatches.push(match[1]);
        }
      }
    }

    const joined = sqlMatches.join('\n\n');
    return filterCreate ? filterToCreateOnly(joined) : joined;
  }, []);

  // Remove code blocks from text (for concise chat explanations)
  const removeCodeBlocks = (text) => {
    return text.replace(/```[\s\S]*?```/g, '').trim();
  };

  // Build a concise, human-readable summary from parsed schema
  const buildSchemaSummary = (tables, relationships) => {
    if (!tables || tables.length === 0) return 'No tables were created.';
    const lines = [];
    lines.push(`Created ${tables.length} table${tables.length > 1 ? 's' : ''}.`);
    tables.forEach(t => {
      const colList = (t.columns || []).map(c => {
        const flags = [];
        if (c.pk) flags.push('PK');
        if (c.unique) flags.push('UNIQUE');
        if (!c.nullable) flags.push('NOT NULL');
        if (c.identity) flags.push('IDENTITY');
        return `${c.name} ${String(c.type).toLowerCase()}${flags.length ? ' [' + flags.join(', ') + ']' : ''}`;
      });
      const colsStr = colList.join(', ');
      const capitalizedName = t.name.charAt(0).toUpperCase() + t.name.slice(1);
      lines.push(`- <span class="msg-label">${capitalizedName}:</span> <span class="msg-details">${colsStr}</span>`);
    });
    if (relationships && relationships.length) {
      const rels = relationships.map(r => `${r.from} -> ${r.to}`);
      lines.push(`<span class="msg-label">Relationships (${relationships.length}):</span> <span class="msg-details">${rels.join('; ')}</span>`);
    }
    return lines.join('\n');
  };

  function parseSQLToSchemaAndRelations(rawSql) {
    const noLineComments = rawSql.replace(/--.*$/gm, '');
    const noBlockComments = noLineComments.replace(/\/\*[\s\S]*?\*\//g, '');
    const sql = noBlockComments;

    const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w_]+)\s*\(([\s\S]*?)\)(?:\s*ENGINE\s*=\s*\w+)?(?:\s*DEFAULT\s+CHARSET\s*=\s*\w+)?(?:\s*COLLATE\s*=\s*[\w_]+)?\s*;/gi;
    const fkRegex = /FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([\w_]+)\s*\(([^)]+)\)/gi;
    const inlinePK = /\bPRIMARY\s+KEY\b/i;
    const identityRx = /\bIDENTITY\b|\bAUTO_INCREMENT\b/i;
    const uniqueRx = /\bUNIQUE\b/i;

    const tables = [];
    const relationships = [];

    let tblMatch;
    while ((tblMatch = tableRegex.exec(sql)) !== null) {
      const tableName = tblMatch[1];
      const body = tblMatch[2];

      const lines = body
        .split(/,(?![^(]*\))/)
        .map(l => l.trim())
        .filter(l => l.length);

      const tableLevelPK = new Set();
      const tableLevelUnique = new Set();

      lines.forEach(l => {
        const pkMatch = l.match(/^PRIMARY\s+KEY\s*\(([^)]+)\)/i);
        if (pkMatch) {
          pkMatch[1].split(',').map(c => c.trim()).forEach(c => tableLevelPK.add(c));
        }

        const uniqueMatch = l.match(/^(?:UNIQUE\s+KEY\s*\(([^)]+)\)|UNIQUE\s*\(([^)]+)\))/i);
        if (uniqueMatch) {
          const cols = uniqueMatch[1] || uniqueMatch[2];
          cols.split(',').map(c => c.trim()).forEach(c => tableLevelUnique.add(c));
        }
      });

      const columns = [];
      lines.forEach(l => {
        if (/^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)\b/i.test(l)) return;

        const colDef = l.match(/^([\w_]+)\s+([^\s]+)(.*)$/i);
        if (!colDef) return;
        const [, name, type, rest] = colDef;
        const RU = rest.toUpperCase();

        const pk = inlinePK.test(rest) || tableLevelPK.has(name);
        const identity = identityRx.test(RU);
        const nullable = !/NOT\s+NULL/i.test(RU);
        const unique = uniqueRx.test(rest) || tableLevelUnique.has(name);

        columns.push({ name, type, pk, identity, nullable, unique });
      });

      let fkMatch;
      while ((fkMatch = fkRegex.exec(body)) !== null) {
        const fromCols = fkMatch[1].split(',').map(c => c.trim());
        const toTable = fkMatch[2].trim();
        const toCols = fkMatch[3].split(',').map(c => c.trim());

        fromCols.forEach((fc, i) => {
          relationships.push({
            from: `${tableName}.${fc}`,
            to: `${toTable}.${toCols[i]}`
          });
        });
      }

      tables.push({ name: tableName, columns });
    }

    return { tables, relationships };
  }

  const handleSubmit = useCallback(async (e, customMessage = null) => {
    if (e) e.preventDefault();
    const messageToSend = customMessage || message;
    if (!messageToSend.trim()) return;

    const hiddenInstruction = isFinalized
      ? `\n\nCONTEXT: The user has a finalized database with the following schema:\n${finalizedSchema}\n\nTASK: Respond to the user's request. You can:\n1. Generate SELECT queries for data retrieval\n2. Suggest ALTER TABLE statements to add/modify columns in existing tables\n3. Suggest CREATE TABLE for new tables that fit within this database's context\n\nRESTRICTIONS:\n- DO NOT create entirely new databases (no CREATE DATABASE)\n- DO NOT suggest DROP DATABASE or major restructuring\n- Keep modifications within the context of the existing schema\n- For queries: provide clear SELECT statements with JOINs, WHERE, GROUP BY as needed\n- For schema changes: provide ALTER TABLE or CREATE TABLE statements\n- Always provide SQL in fenced code blocks (\`\`\`sql)\n- Include brief explanations`
      : "\n\nCONTEXT: The user wants to create a new database schema.\n\nREQUIREMENTS:\n1. Create database in MySQL syntax\n2. Only include tables explicitly requested by the user; DO NOT add extra tables\n3. Model relationships as parent→child with FOREIGN KEY constraints INLINE in child tables\n4. Use appropriate data types: VARCHAR(length), TEXT, DATETIME, BOOLEAN, INT UNSIGNED\n5. Include NOT NULL and UNIQUE constraints where appropriate\n6. RESPOND WITH ONLY ONE FENCED SQL CODE BLOCK (\`\`\`sql)\n7. STRICTLY INCLUDE ONLY CREATE DATABASE and CREATE TABLE statements\n8. DO NOT include: INSERT, UPDATE, DELETE, SELECT, DROP, TRUNCATE, ALTER, COMMENT\n9. DO NOT add any prose outside the code block";

    const formattedMessage = message.trim().endsWith(".")
      ? message.trim()
      : message.trim() + ".";

    const apiMessage = `${formattedMessage} ${hiddenInstruction}`;

    const userMessage = { role: "user", text: message.trim() };
    setChatMessages((prev) => [...prev, userMessage]);

    // Create a temporary history ID for this session if we don't have one yet
    // This allows messages to be saved before finalization
    let sessionHistoryId = currentHistoryId;
    if (!sessionHistoryId && chatMessages.length === 0) {
      // First message in a new chat - we'll save it when DB is finalized
      sessionHistoryId = null;
    }

    // Save user message to Firestore if we have a history ID
    if (sessionHistoryId) {
      await saveChatMessage(userMessage);
    }

    setMessage("");
    setLoading(true);

    // ✅ FORCE scroll on message send (ChatGPT behavior)
    requestAnimationFrame(() => {
      scrollToBottom('smooth');
    });

    try {
      let aiResponse = "";
      const testPrompt = messageToSend.trim().replace(/\.$/, ''); // Remove trailing period for test

      // Test prompts only work when NOT finalized (schema creation mode)
      if (!isFinalized && testPrompt === "1") {
        aiResponse = "```sql\nCREATE TABLE Buildings (\n    building_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    building_name VARCHAR(100) NOT NULL UNIQUE,\n    location VARCHAR(255)\n);\nCREATE TABLE Departments (\n    department_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    department_name VARCHAR(100) NOT NULL UNIQUE\n);\nCREATE TABLE Faculties (\n    faculty_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(50) NOT NULL,\n    last_name VARCHAR(50) NOT NULL,\n    email VARCHAR(100) NOT NULL UNIQUE,\n    phone_number VARCHAR(20) UNIQUE,\n    hire_date DATE NOT NULL,\n    department_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (department_id) REFERENCES Departments(department_id)\n);\nCREATE TABLE Rooms (\n    room_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    room_number VARCHAR(20) NOT NULL,\n    capacity INT UNSIGNED NOT NULL,\n    building_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (building_id) REFERENCES Buildings(building_id),\n    UNIQUE (building_id, room_number)\n);\nCREATE TABLE Programs (\n    program_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    program_name VARCHAR(100) NOT NULL UNIQUE,\n    degree_type VARCHAR(50) NOT NULL,\n    department_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (department_id) REFERENCES Departments(department_id)\n);\nCREATE TABLE Courses (\n    course_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    course_code VARCHAR(20) NOT NULL UNIQUE,\n    course_title VARCHAR(255) NOT NULL,\n    credits DECIMAL(3, 1) NOT NULL,\n    description TEXT,\n    department_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (department_id) REFERENCES Departments(department_id)\n);\nCREATE TABLE Semesters (\n    semester_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    semester_name VARCHAR(50) NOT NULL UNIQUE,\n    start_date DATE NOT NULL,\n    end_date DATE NOT NULL\n);\nCREATE TABLE Students (\n    student_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(50) NOT NULL,\n    last_name VARCHAR(50) NOT NULL,\n    date_of_birth DATE,\n    email VARCHAR(100) NOT NULL UNIQUE,\n    phone_number VARCHAR(20) UNIQUE,\n    enrollment_date DATE NOT NULL,\n    program_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (program_id) REFERENCES Programs(program_id)\n);\nCREATE TABLE Sections (\n    section_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    section_number VARCHAR(10) NOT NULL,\n    course_id INT UNSIGNED NOT NULL,\n    semester_id INT UNSIGNED NOT NULL,\n    faculty_id INT UNSIGNED NOT NULL,\n    room_id INT UNSIGNED NOT NULL,\n    schedule_time VARCHAR(50),\n    FOREIGN KEY (course_id) REFERENCES Courses(course_id),\n    FOREIGN KEY (semester_id) REFERENCES Semesters(semester_id),\n    FOREIGN KEY (faculty_id) REFERENCES Faculties(faculty_id),\n    FOREIGN KEY (room_id) REFERENCES Rooms(room_id),\n    UNIQUE (course_id, semester_id, section_number)\n);\nCREATE TABLE Enrollments (\n    enrollment_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    student_id INT UNSIGNED NOT NULL,\n    section_id INT UNSIGNED NOT NULL,\n    enrollment_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n    FOREIGN KEY (student_id) REFERENCES Students(student_id),\n    FOREIGN KEY (section_id) REFERENCES Sections(section_id),\n    UNIQUE (student_id, section_id)\n);\nCREATE TABLE Grades (\n    grade_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    enrollment_id INT UNSIGNED NOT NULL UNIQUE,\n    grade_value VARCHAR(5),\n    grade_date DATETIME DEFAULT CURRENT_TIMESTAMP,\n    FOREIGN KEY (enrollment_id) REFERENCES Enrollments(enrollment_id)\n);\nCREATE TABLE Staff (\n    staff_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(50) NOT NULL,\n    last_name VARCHAR(50) NOT NULL,\n    email VARCHAR(100) NOT NULL UNIQUE,\n    phone_number VARCHAR(20) UNIQUE,\n    position VARCHAR(100) NOT NULL,\n    hire_date DATE NOT NULL\n);\nCREATE TABLE Advisors (\n    advisor_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    student_id INT UNSIGNED NOT NULL UNIQUE,\n    faculty_id INT UNSIGNED NOT NULL,\n    assigned_date DATE NOT NULL,\n    FOREIGN KEY (student_id) REFERENCES Students(student_id),\n    FOREIGN KEY (faculty_id) REFERENCES Faculties(faculty_id)\n);\nCREATE TABLE Events (\n    event_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    event_name VARCHAR(255) NOT NULL,\n    event_description TEXT,\n    event_start_time DATETIME NOT NULL,\n    event_end_time DATETIME NOT NULL,\n    location VARCHAR(255)\n);\nCREATE TABLE FinancialAid (\n    aid_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    student_id INT UNSIGNED NOT NULL,\n    semester_id INT UNSIGNED,\n    aid_type VARCHAR(100) NOT NULL,\n    amount DECIMAL(10, 2) NOT NULL,\n    award_date DATE NOT NULL,\n    FOREIGN KEY (student_id) REFERENCES Students(student_id),\n    FOREIGN KEY (semester_id) REFERENCES Semesters(semester_id)\n);\n```"
      } else if (!isFinalized && testPrompt === "2") {
        aiResponse = "```sql\nCREATE DATABASE library_db;\nUSE library_db;\nCREATE TABLE Authors (\n    author_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(100) NOT NULL,\n    last_name VARCHAR(100) NOT NULL,\n    nationality VARCHAR(100),\n    birth_date DATE\n);\nCREATE TABLE Publishers (\n    publisher_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    publisher_name VARCHAR(255) NOT NULL UNIQUE,\n    address VARCHAR(255),\n    phone_number VARCHAR(50) UNIQUE\n);\nCREATE TABLE Books (\n    book_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    title VARCHAR(255) NOT NULL,\n    isbn VARCHAR(13) NOT NULL UNIQUE,\n    publication_year INT UNSIGNED,\n    genre VARCHAR(100),\n    publisher_id INT UNSIGNED NOT NULL,\n    author_id INT UNSIGNED NOT NULL,\n    CONSTRAINT fk_publisher\n    FOREIGN KEY (publisher_id) REFERENCES Publishers(publisher_id),\n    CONSTRAINT fk_author\n    FOREIGN KEY (author_id) REFERENCES Authors(author_id)\n);\nCREATE TABLE Members (\n    member_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(100) NOT NULL,\n    last_name VARCHAR(100) NOT NULL,\n    email VARCHAR(255) NOT NULL UNIQUE,\n    phone_number VARCHAR(50) UNIQUE,\n    registration_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP\n);\nCREATE TABLE Loans (\n    loan_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    book_id INT UNSIGNED NOT NULL,\n    member_id INT UNSIGNED NOT NULL,\n    loan_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n    due_date DATETIME NOT NULL,\n    return_date DATETIME,\n    CONSTRAINT fk_loan_book\n    FOREIGN KEY (book_id) REFERENCES Books(book_id),\n    CONSTRAINT fk_loan_member\n    FOREIGN KEY (member_id) REFERENCES Members(member_id)\n);\n```"
      } else if (!isFinalized && testPrompt === "3") {
        aiResponse = "```sql\nCREATE DATABASE library_db;\nUSE library_db;\nCREATE TABLE Authors (\n    author_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(100) NOT NULL,\n    last_name VARCHAR(100) NOT NULL,\n    nationality VARCHAR(100),\n    birth_date DATE\n);\nCREATE TABLE Publishers (\n    publisher_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    publisher_name VARCHAR(255) NOT NULL UNIQUE,\n    address VARCHAR(255),\n    phone_number VARCHAR(50) UNIQUE\n);\nCREATE TABLE Books (\n    book_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    title VARCHAR(255) NOT NULL,\n    isbn VARCHAR(13) NOT NULL UNIQUE,\n    publication_year INT UNSIGNED,\n    genre VARCHAR(100),\n    publisher_id INT UNSIGNED NOT NULL,\n    author_id INT UNSIGNED NOT NULL,\n    CONSTRAINT fk_publisher\n    FOREIGN KEY (publisher_id) REFERENCES Publishers(publisher_id),\n    CONSTRAINT fk_author\n    FOREIGN KEY (author_id) REFERENCES Authors(author_id)\n);\n```"
      } else {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
        const body = {
          contents: [{ parts: [{ text: apiMessage }] }]
        };
        try {
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          });
          if (!response.ok) {
            let errorMsg = 'API error';
            try {
              const errorData = await response.json();
              errorMsg += ': ' + (errorData.error?.message || JSON.stringify(errorData));
            } catch { }
            throw new Error(errorMsg);
          }
          const data = await response.json();
          // Gemini returns response in data.candidates[0].content.parts[0].text
          aiResponse = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';
        } catch (err) {
          aiResponse = 'Error: ' + err.message;
        }
        console.log("Response: ", aiResponse);
      }

      const sqlCode = extractSQLCode(aiResponse, !isFinalized);
      let explanationOnly = removeCodeBlocks(aiResponse);
      let parsedTables = [];
      let parsedRelationships = [];
      
      // Store the original AI response with code blocks for chat history
      const originalAiResponse = aiResponse;

      if (isFinalized && sqlCode) {
        // In query mode: separate schema-changing SQL from data queries
        const { migrationSQL, querySQL } = splitAndClassifySQL(sqlCode);

        // Data queries (SELECT / INSERT / UPDATE / DELETE / etc.) → query section
        if (querySQL) {
          setGeneratedQueries(prev =>
            prev && prev.trim()
              ? `${prev.trim()}\n\n${querySQL}`
              : querySQL
          );
          addQueryToHistory(querySQL, messageToSend);
        }

        // Schema changes (CREATE / ALTER / DROP / TRUNCATE / etc.) → migration section
        if (migrationSQL) {
          const baseSchema = (finalizedSchema || '').trim();
          const newSchemaSQL = baseSchema
            ? `${baseSchema}\n\n${migrationSQL}`
            : migrationSQL;

          updateDatabaseCode(newSchemaSQL);

          const parsed = parseSQLToSchemaAndRelations(newSchemaSQL);
          parsedTables = parsed.tables || [];
          const relsParentToChild = (parsed.relationships || []).map(r => {
            const [fromTbl, fromCol] = (r.from || '').split('.');
            const [toTbl, toCol] = (r.to || '').split('.');
            return { from: `${toTbl}.${toCol}`, to: `${fromTbl}.${fromCol}` };
          });
          parsedRelationships = relsParentToChild;
          updateDatabaseSchema({
            tables: parsedTables,
            relationships: parsedRelationships,
          });
          // Persist updated schema to history / Firestore
          await updateHistorySchema(newSchemaSQL);
        }
      } else if (sqlCode && !isFinalized) {
        updateDatabaseCode(sqlCode);
        const parsed = parseSQLToSchemaAndRelations(sqlCode);
        parsedTables = parsed.tables || [];
        const relsParentToChild = (parsed.relationships || []).map(r => {
          const [fromTbl, fromCol] = (r.from || '').split('.');
          const [toTbl, toCol] = (r.to || '').split('.');
          return { from: `${toTbl}.${toCol}`, to: `${fromTbl}.${fromCol}` };
        });
        parsedRelationships = relsParentToChild;
        updateDatabaseSchema({
          tables: parsedTables,
          relationships: parsedRelationships,
        });
      }

      // Build a concise explanation for the chat (no raw SQL blocks)
      if (!explanationOnly) {
        if (isFinalized) {
          explanationOnly = sqlCode
            ? "I generated the SQL statements shown in the query/migration panels."
            : "I generated the SQL statements above.";
        } else {
          explanationOnly = buildSchemaSummary(parsedTables, parsedRelationships);
        }
      }


      const aiMessage = { role: "ai", text: originalAiResponse };
      setChatMessages((prev) => [...prev, aiMessage]);

      // Save AI message to Firestore if we have a history ID (after finalization)
      if (currentHistoryId) {
        await saveChatMessage(aiMessage);
      }

      // ✅ Ensure AI response is visible
      requestAnimationFrame(() => {
        scrollToBottom('smooth');
      });
    } catch (error) {
      const errorMessage = { role: "ai", text: `Error: ${error.message}` };
      setChatMessages((prev) => [
        ...prev,
        errorMessage,
      ]);

      if (currentHistoryId) {
        await saveChatMessage(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  }, [
    message,
    isFinalized,
    finalizedSchema,
    apiKey,
    setGeneratedQueries,
    addQueryToHistory,
    updateDatabaseCode,
    updateDatabaseSchema,
    updateHistorySchema,
    extractSQLCode,
    currentHistoryId,
    saveChatMessage,
    setChatMessages
  ]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const autoResize = () => {
    const textarea = textareaRef.current;
    const form = formRef.current;

    if (textarea && form) {
      textarea.style.height = 'auto';
      const newHeight = Math.min(textarea.scrollHeight, 150);
      textarea.style.height = `${newHeight}px`;

      // Calculate total form height (padding + textarea + actions area)
      const totalFormHeight = 20 + newHeight + 12 + 46; // top padding + textarea + gap + actions height

      // Update element positions based on form height
      const baseBottom = 35; // Form's bottom position
      const formBottom = baseBottom + totalFormHeight;

      // Position elements above the form with proper spacing
      if (geminiStatusRef.current) {
        geminiStatusRef.current.style.bottom = `${formBottom + 15}px`;
      }
      if (optionsRef.current) {
        const statusHeight = 30; // Approximate height of gemini-status
        optionsRef.current.style.bottom = `${formBottom + 15 + statusHeight + 10}px`;
      }
      if (headerRef.current) {
        const statusHeight = 30;
        const optionsHeight = 40; // Approximate height of option-buttons
        headerRef.current.style.bottom = `${formBottom + 15 + statusHeight + 10 + optionsHeight + 10}px`;
      }

      if (formRef.current) {
        const topPadding = 20;
        formRef.current.style.paddingTop = `${topPadding}px`;
      }
    }
  };

  useEffect(() => {
    if (registerInstructionHandler) {
      registerInstructionHandler(async (payload) => {
        const isObj = payload && typeof payload === 'object';
        const text = isObj ? (payload.text || '') : String(payload || '');
        const autoSend = isObj ? !!payload.autoSend : false;

        setMessage(text);
        if (textareaRef.current) textareaRef.current.focus();

        if (autoSend && text.trim()) {
          //simulate chat send thing
          if (!formRef.current) return;
          setTimeout(() => {
            formRef.current?.requestSubmit();
          }, 0);
        }
      });
    }
    // We only want to register this once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerInstructionHandler]);

  useEffect(() => {
    autoResize();
  }, [message]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  }, []);

  // Scroll to bottom when chat messages are loaded from history
  useEffect(() => {
    if (chatMessages.length > 0) {
      // Use requestAnimationFrame to ensure DOM is updated before scrolling
      requestAnimationFrame(() => {
        scrollToBottom('instant');
      });
    }
  }, [chatMessages]);

  // Ensure elements are positioned correctly when starting a new chat
  useEffect(() => {
    if (!isFinalized && chatMessages.length === 0) {
      requestAnimationFrame(() => {
        autoResize();
      });
    }
  }, [isFinalized, chatMessages.length]);

  useEffect(() => {
    const handleScroll = () => {
      if (chatContainerRef.current) {
        const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
        const isAtBottom = scrollHeight - scrollTop - clientHeight <= 10;
        setShowScrollDown(!isAtBottom);
      }
    };

    const container = chatContainerRef.current;
    if (container) {
      container.addEventListener('scroll', handleScroll);
      handleScroll();
    }

    return () => {
      if (container) {
        container.removeEventListener('scroll', handleScroll);
      }
    };
  }, [chatMessages]);

  const handleOptionClick = (option) => {
    let promptText = '';

    switch (option) {
      case 'A Slack clone':
        promptText = 'Create a Slack clone with channels, direct messages, and user profiles. Include tables for users, channels, messages, and channel memberships.';
        break;
      case 'Document database':
        promptText = 'Create a document database schema with support for hierarchical document storage, versioning, and metadata. Include tables for documents, versions, and tags.';
        break;
      case 'Todo list':
        promptText = 'Create a todo list application with support for multiple lists, due dates, priorities, and task categories. Include tables for users, lists, tasks, and categories.';
        break;
      default:
        promptText = option;
    }

    setMessage(promptText);

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        autoResize();
      }
    }, 0);
  };

  const formatAIMessage = (text) => {
    if (!text) return null;

    // Check if this is an explanation-only message (no code blocks)
    // or the original AI response with code blocks
    const hasCodeBlocks = text.includes('```');
    
    if (!hasCodeBlocks) {
      // This is an explanation-only message, format it as before
      const result = formatExplanationOnly(text);
      return result || null; // Return null if formatting resulted in empty content
    }

    // This is the original AI response with code blocks, parse and render them
    return formatMessageWithCodeBlocks(text);
  };

  const formatExplanationOnly = (text) => {
    if (!text?.trim()) return null;
  
    const lines = text.split('\n');
    const firstLine = lines[0]?.trim();
    const isFirstLineSummary = firstLine && (
      /^Created \d+ tables?\.$/i.test(firstLine) ||
      /^Generated \d+ queries?\.$/i.test(firstLine) ||
      firstLine.match(/\.$/)
    );
  
    let formatted = isFirstLineSummary 
      ? `${firstLine}\n${lines.slice(1).join('\n')}`
      : text;
  
    formatted = formatted
      .replace(/\*\*\*([^*]+)\*\*\*/g, '<em>$1</em>')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/^\s*[-*]\s+/gm, '• ')
      .replace(/\n\s*[*]\s+/g, '\n• ')
      .replace(/\n\s*\d+\.\s+/g, '\n• ')
      .replace(/^#+\s*(.+)$/gm, (m, p1) => `${p1}`);
  
    const processedLines = formatted.split('\n');
    let inList = false;
    let listItems = [];
    const rendered = [];
  
    processedLines.forEach((line, idx) => {
      const trimmed = line.trim();
  
      if (trimmed.startsWith('• ')) {
        inList = true;
        let content = trimmed.substring(2).trim();
  
        if (content.includes(':') && !content.includes('class="msg-label"')) {
          const colonIndex = content.indexOf(':');
          const label = content.substring(0, colonIndex).trim();
          const details = content.substring(colonIndex + 1).trim();
  
          if (label && details) {
            const capitalizedLabel = label.charAt(0).toUpperCase() + label.slice(1);
            content = `<span class="msg-label">${capitalizedLabel}:</span> <span class="msg-details">${details}</span>`;
          }
        }
  
        listItems.push(<li key={`li-${idx}`} dangerouslySetInnerHTML={{ __html: content }} />);
      } else {
        if (inList) {
          rendered.push(<ul key={`ul-${idx}`}>{listItems}</ul>);
          listItems = [];
          inList = false;
        }
  
        if (trimmed) {
          const hasHTML = /(<strong>|<em>|<code>|<span)/.test(trimmed);
          rendered.push(
            hasHTML 
              ? <div key={`text-${idx}`} dangerouslySetInnerHTML={{ __html: trimmed }} />
              : <div key={`text-${idx}`}>{trimmed}</div>
          );
        } else if (idx > 0 && processedLines[idx - 1]?.trim() && rendered.length > 0) {
          rendered.push(<br key={`br-${idx}`} />);
        }
      }
    });
  
    if (inList && listItems.length > 0) {
      rendered.push(<ul key="ul-final">{listItems}</ul>);
    }
  
    return rendered.length > 0 ? rendered : null;
  };
  
  const formatMessageWithCodeBlocks = (text) => {
    const blocks = [];
    const codeFenceRegex = /```(\w+)?\s*([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;
  
    while ((match = codeFenceRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        const textContent = text.slice(lastIndex, match.index).trim();
        if (textContent) {
          blocks.push({ type: 'text', content: textContent });
        }
      }
  
      const codeContent = match[2].replace(/^\n+/, '').replace(/\n+$/, '');
      blocks.push({
        type: 'code',
        lang: (match[1] || '').toLowerCase(),
        content: codeContent
      });
      lastIndex = codeFenceRegex.lastIndex;
    }
  
    if (lastIndex < text.length) {
      const remainingText = text.slice(lastIndex).trim();
      if (remainingText) {
        blocks.push({ type: 'text', content: remainingText });
      }
    }
  
    const rendered = [];
  
    blocks.forEach((block, blockIdx) => {
      if (block.type === 'code') {
        rendered.push(
          <CodeBlock key={`code-${blockIdx}`} language={block.lang}>
            {block.content}
          </CodeBlock>
        );
      } else {
        const textBlocks = formatExplanationOnly(block.content);
        if (textBlocks) {
          if (Array.isArray(textBlocks)) {
            rendered.push(...textBlocks.map((el, idx) => 
              React.cloneElement(el, { key: `text-${blockIdx}-${idx}` })
            ));
          } else {
            rendered.push(<div key={`text-${blockIdx}`}>{textBlocks}</div>);
          }
        }
      }
    });
  
    return rendered.length > 0 ? rendered : text;
  };

  const isLargeMessage = (text) => {
    return text.length > 50 || text.includes('\n');
  };

  const scrollToBottom = (behavior = 'smooth') => {
    const container = chatContainerRef.current;
    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  };

  return (
    <div className={`chatbox-container ${hasContent ? 'has-content' : ''}`}>
      {chatMessages.length > 0 ? (
        <div className="chat-messages-container" ref={chatContainerRef}>
          <div className="chat-messages">
            {chatMessages.map((msg, idx) => (
              <div
                key={idx}
                className={`message-container ${msg.role === 'user' ?
                  (isLargeMessage(msg.text) ? 'user-message large-message' : 'user-message') :
                  'ai-message'}`}
              >
                <div className="message-bubble">
                  {msg.role === 'ai' ? formatAIMessage(msg.text) : msg.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="typing-indicator">Working on it...</div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>
      ) : null}

      {isFinalized && chatMessages.length === 0 && (
        <div className="finalized-mode-indicator">
          Query Mode Active - Ask questions about your database
        </div>
      )}
      {!isFinalized && chatMessages.length === 0 && apiKey && (
        <>
          <div className="chatbox-header" ref={headerRef}>
            <div className="chatbox-title">
              What would you like to create?
            </div>
            <div className="chatbox-description">
              Describe what you want to build and add any specific database requirements.
            </div>
          </div>
          <div className="option-buttons" ref={optionsRef}>
            <button
              className="option-btn"
              onClick={() => handleOptionClick("A Slack clone")}
            >
              A Slack clone
            </button>
            <button
              className="option-btn"
              onClick={() => handleOptionClick("Document database")}
            >
              Document database
            </button>
            <button
              className="option-btn"
              onClick={() => handleOptionClick("Todo list")}
            >
              Todo list
            </button>
          </div>

        </>
      )}

      <button
        className={`scroll-to-bottom-btn ${showScrollDown && chatMessages.length > 0 ? 'visible' : ''
          }`}
        onClick={() => scrollToBottom('smooth')}
      >

        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
          <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z" />
        </svg>
      </button>
      <div className="gemini-status" ref={geminiStatusRef}>
        <ApiKeyInlineButton setKey={setApiKey} />
      </div>
      <form className="chatbox-form" ref={formRef} onSubmit={handleSubmit}>
        <div className="chatbox-content">
          <textarea
            ref={textareaRef}
            className="chatbox-input"
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setHasContent(e.target.value.trim().length > 0);
            }}
            placeholder="Message AI or write SQL"
            onKeyDown={handleKeyDown}
            rows="1"
            disabled={loading || !apiKey}
          />
          <div className="chatbox-actions">
            <button type="button" className="attachment-btn">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="17 8 12 3 7 8"></polyline>
                <line x1="12" y1="3" x2="12" y2="15"></line>
              </svg>
            </button>
            <button type="submit" className="send-btn" disabled={loading || !message.trim() || !apiKey}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13"></line>
                <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
              </svg>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default ChatBox;