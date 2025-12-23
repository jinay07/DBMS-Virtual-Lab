import React, { useState, useRef, useEffect } from 'react';
import { fetchGeminiResponse } from '../utils/geminiApi';
import { useDatabaseContext } from '../context/DatabaseContext';
import { getApiKey } from '../utils/apiKeyStore'
import ApiKeyInlineButton from './ApiKeyInlineButton';
import '../styles/ChatBox.css';

const ChatBox = () => {
  const [message, setMessage] = useState('');
  const [chat, setChat] = useState([]); // [{role: 'user'|'ai', text: string}]
  const [loading, setLoading] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const { updateDatabaseCode, updateDatabaseSchema, registerInstructionHandler, isFinalized, finalizedSchema, setGeneratedQueries } = useDatabaseContext();
  const textareaRef = useRef(null);
  const formRef = useRef(null);
  const chatContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const [apiKey, setApiKey] = useState(() => getApiKey() ?? "");

  // Keep only CREATE* statements from a SQL script
  const filterToCreateOnly = (sql) => {
    if (!sql) return '';
    // Split by semicolons while preserving statement boundaries; handle edge cases simply
    const parts = sql
      .split(/;\s*/)
      .map(s => s.trim())
      .filter(Boolean);
    const createOnly = parts.filter(stmt => /^CREATE\b/i.test(stmt));
    return createOnly.length ? createOnly.map(s => s.endsWith(';') ? s : s + ';').join('\n\n') : '';
  };

  // Extract SQL code from response
  const extractSQLCode = (text, filterCreate = true) => {
    // Look for SQL code blocks (between ```sql and ```)
    const sqlRegex = /```(?:sql)?\s*([\s\S]*?)\s*```/g;
    const sqlMatches = [];
    let match;
    
    while ((match = sqlRegex.exec(text)) !== null) {
      sqlMatches.push(match[1]);
    }
    
    // If no SQL code blocks with explicit sql tag, look for generic code blocks that might contain SQL
    if (sqlMatches.length === 0) {
      const codeBlockRegex = /```\s*([\s\S]*?)\s*```/g;
      while ((match = codeBlockRegex.exec(text)) !== null) {
        // Check if this looks like SQL (contains CREATE TABLE, etc.)
        if (match[1].includes('CREATE TABLE') || 
            match[1].includes('ALTER TABLE') || 
            match[1].includes('INSERT INTO') ||
            match[1].includes('SELECT ')) {
          sqlMatches.push(match[1]);
        }
      }
    }
    
    // Join all SQL blocks with newlines
    const joined = sqlMatches.join('\n\n');
    // Only filter to CREATE statements if filterCreate is true (schema mode)
    return filterCreate ? filterToCreateOnly(joined) : joined;
  };

  // Remove code blocks from text
  const removeCodeBlocks = (text) => {
    return text.replace(/```[\s\S]*?```/g, '').trim();
  };

  // Check if text contains SQL code
  const containsSQLCode = (text) => {
    return text.includes('CREATE TABLE') || 
           text.includes('ALTER TABLE') || 
           text.includes('INSERT INTO') ||
           text.includes('SELECT ') ||
           text.includes('```sql') ||
           (text.includes('```') && text.includes('TABLE'));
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
      lines.push(`- ${t.name}: ${colsStr}`);
    });
    if (relationships && relationships.length) {
      const rels = relationships.map(r => `${r.from} -> ${r.to}`);
      lines.push(`Relationships (${relationships.length}): ${rels.join('; ')}`);
    }
    return lines.join('\n');
  };

/**
 * Parse a SQL script (with one or more CREATE TABLE statements)
 * into { tables: [ { name, columns: [ … ] } ], relationships: [ … ] }.
 */
function parseSQLToSchemaAndRelations(rawSql) {
  // 1) Remove all comments first
  const noLineComments  = rawSql.replace(/--.*$/gm, '');
  const noBlockComments = noLineComments.replace(/\/\*[\s\S]*?\*\//g, '');
  const sql = noBlockComments;

  // 2) Regexes - Updated to handle ENGINE clauses and other table options
  const tableRegex   = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w_]+)\s*\(([\s\S]*?)\)(?:\s*ENGINE\s*=\s*\w+)?(?:\s*DEFAULT\s+CHARSET\s*=\s*\w+)?(?:\s*COLLATE\s*=\s*[\w_]+)?\s*;/gi;
  const fkRegex      = /FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([\w_]+)\s*\(([^)]+)\)/gi;
  const inlinePK     = /\bPRIMARY\s+KEY\b/i;
  const identityRx   = /\bIDENTITY\b|\bAUTO_INCREMENT\b/i;
  const uniqueRx     = /\bUNIQUE\b/i; // Added regex for UNIQUE constraint

  const tables = [];
  const relationships = [];

  let tblMatch;
  while ((tblMatch = tableRegex.exec(sql)) !== null) {
    const tableName = tblMatch[1];
    const body       = tblMatch[2];

    // 3) Split columns & constraints by commas not in parens
    const lines = body
      .split(/,(?![^(]*\))/)
      .map(l => l.trim())
      .filter(l => l.length);

    // 4) Gather any table‐level PRIMARY KEY(col, …) and UNIQUE KEY(col, ...)
    const tableLevelPK = new Set();
    const tableLevelUnique = new Set();
    
    lines.forEach(l => {
      // Table-level PRIMARY KEY
      const pkMatch = l.match(/^PRIMARY\s+KEY\s*\(([^)]+)\)/i);
      if (pkMatch) {
        pkMatch[1].split(',').map(c => c.trim()).forEach(c => tableLevelPK.add(c));
      }
      
      // Table-level UNIQUE KEY or just UNIQUE
      const uniqueMatch = l.match(/^(?:UNIQUE\s+KEY\s*\(([^)]+)\)|UNIQUE\s*\(([^)]+)\))/i);
      if (uniqueMatch) {
        const cols = uniqueMatch[1] || uniqueMatch[2];
        cols.split(',').map(c => c.trim()).forEach(c => tableLevelUnique.add(c));
      }
    });

    // 5) Parse columns
    const columns = [];
    lines.forEach(l => {
      // skip table-level constraints
      if (/^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)\b/i.test(l)) return;

      // name, type, rest
      const colDef = l.match(/^([\w_]+)\s+([^\s]+)(.*)$/i);
      if (!colDef) return;
      const [, name, type, rest] = colDef;
      const RU = rest.toUpperCase();

      const pk       = inlinePK.test(rest) || tableLevelPK.has(name);
      const identity = identityRx.test(RU);
      const nullable = !/NOT\s+NULL/i.test(RU);
      const unique   = uniqueRx.test(rest) || tableLevelUnique.has(name); // Check for UNIQUE constraint

      columns.push({ name, type, pk, identity, nullable, unique }); // Added unique property
    });

    // 6) Parse FOREIGN KEYs
    let fkMatch;
    while ((fkMatch = fkRegex.exec(body)) !== null) {
      const fromCols = fkMatch[1].split(',').map(c => c.trim());
      const toTable  = fkMatch[2].trim();
      const toCols   = fkMatch[3].split(',').map(c => c.trim());

      fromCols.forEach((fc, i) => {
        relationships.push({
          from: `${tableName}.${fc}`,
          to:   `${toTable}.${toCols[i]}`
        });
      });
    }

    tables.push({ name: tableName, columns });
  }

  return { tables, relationships };
}

  const handleSubmit = async (e, customMessage = null) => {
    if (e) e.preventDefault();
    const messageToSend = customMessage || message;
    if (!messageToSend.trim()) return;

    // Check if database is finalized - use different prompt for queries
    const hiddenInstruction = isFinalized
      ? `Given the following database schema:\n\n${finalizedSchema}\n\nGenerate SQL queries to answer the user's question. Provide clear, executable SQL statements in a code block. Include brief explanations of what each query does. Focus on SELECT statements, JOINs, and data retrieval. Format the response with the SQL code in a fenced code block.`
      : "The database should be created in MySQL. Only include tables explicitly requested by the user; DO NOT invent or add extra tables. Model relationships so that, conceptually, they are parent→child. Define FOREIGN KEY constraints INLINE in the child tables referencing the parent (standard SQL), avoid ALTER TABLE. Use appropriate data types (VARCHAR, TEXT, DATETIME, BOOLEAN, INT UNSIGNED), include NOT NULL and UNIQUE. IMPORTANT: Respond with ONLY one fenced SQL code block containing STRICTLY CREATE statements (e.g., CREATE DATABASE, CREATE TABLE). DO NOT include INSERT, UPDATE, DELETE, SELECT, DROP, TRUNCATE, ALTER, COMMENT, or any prose outside the code block.";

    // Ensure prompt ends with a period
    const formattedMessage = message.trim().endsWith(".")
      ? message.trim()
      : message.trim() + ".";

    // Add hidden instruction for API only
    const apiMessage = `${formattedMessage} ${hiddenInstruction}`;

    // Store only what the user typed in the chat
    setChat((prev) => [...prev, { role: "user", text: message.trim() }]);
    setMessage("");
    setLoading(true);

    try {
      let aiResponse = "";
      //Dummy Response to avoid overusing api while testing
      if(formattedMessage==="1."){
        //Complex dummy 15 tables
        aiResponse = "```sqlCREATE TABLE Buildings (\n    building_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    building_name VARCHAR(100) NOT NULL UNIQUE,\n    location VARCHAR(255)\n);\nCREATE TABLE Departments (\n    department_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    department_name VARCHAR(100) NOT NULL UNIQUE\n);\nCREATE TABLE Faculties (\n    faculty_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(50) NOT NULL,\n    last_name VARCHAR(50) NOT NULL,\n    email VARCHAR(100) NOT NULL UNIQUE,\n    phone_number VARCHAR(20) UNIQUE,\n    hire_date DATE NOT NULL,\n    department_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (department_id) REFERENCES Departments(department_id)\n);\nCREATE TABLE Rooms (\n    room_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    room_number VARCHAR(20) NOT NULL,\n    capacity INT UNSIGNED NOT NULL,\n    building_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (building_id) REFERENCES Buildings(building_id),\n    UNIQUE (building_id, room_number)\n);\nCREATE TABLE Programs (\n    program_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    program_name VARCHAR(100) NOT NULL UNIQUE,\n    degree_type VARCHAR(50) NOT NULL,\n    department_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (department_id) REFERENCES Departments(department_id)\n);\nCREATE TABLE Courses (\n    course_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    course_code VARCHAR(20) NOT NULL UNIQUE,\n    course_title VARCHAR(255) NOT NULL,\n    credits DECIMAL(3, 1) NOT NULL,\n    description TEXT,\n    department_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (department_id) REFERENCES Departments(department_id)\n);\nCREATE TABLE Semesters (\n    semester_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    semester_name VARCHAR(50) NOT NULL UNIQUE,\n    start_date DATE NOT NULL,\n    end_date DATE NOT NULL\n);\nCREATE TABLE Students (\n    student_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(50) NOT NULL,\n    last_name VARCHAR(50) NOT NULL,\n    date_of_birth DATE,\n    email VARCHAR(100) NOT NULL UNIQUE,\n    phone_number VARCHAR(20) UNIQUE,\n    enrollment_date DATE NOT NULL,\n    program_id INT UNSIGNED NOT NULL,\n    FOREIGN KEY (program_id) REFERENCES Programs(program_id)\n);\nCREATE TABLE Sections (\n    section_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    section_number VARCHAR(10) NOT NULL,\n    course_id INT UNSIGNED NOT NULL,\n    semester_id INT UNSIGNED NOT NULL,\n    faculty_id INT UNSIGNED NOT NULL,\n    room_id INT UNSIGNED NOT NULL,\n    schedule_time VARCHAR(50),\n    FOREIGN KEY (course_id) REFERENCES Courses(course_id),\n    FOREIGN KEY (semester_id) REFERENCES Semesters(semester_id),\n    FOREIGN KEY (faculty_id) REFERENCES Faculties(faculty_id),\n    FOREIGN KEY (room_id) REFERENCES Rooms(room_id),\n    UNIQUE (course_id, semester_id, section_number)\n);\nCREATE TABLE Enrollments (\n    enrollment_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    student_id INT UNSIGNED NOT NULL,\n    section_id INT UNSIGNED NOT NULL,\n    enrollment_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n    FOREIGN KEY (student_id) REFERENCES Students(student_id),\n    FOREIGN KEY (section_id) REFERENCES Sections(section_id),\n    UNIQUE (student_id, section_id)\n);\nCREATE TABLE Grades (\n    grade_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    enrollment_id INT UNSIGNED NOT NULL UNIQUE,\n    grade_value VARCHAR(5),\n    grade_date DATETIME DEFAULT CURRENT_TIMESTAMP,\n    FOREIGN KEY (enrollment_id) REFERENCES Enrollments(enrollment_id)\n);\nCREATE TABLE Staff (\n    staff_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(50) NOT NULL,\n    last_name VARCHAR(50) NOT NULL,\n    email VARCHAR(100) NOT NULL UNIQUE,\n    phone_number VARCHAR(20) UNIQUE,\n    position VARCHAR(100) NOT NULL,\n    hire_date DATE NOT NULL\n);\nCREATE TABLE Advisors (\n    advisor_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    student_id INT UNSIGNED NOT NULL UNIQUE,\n    faculty_id INT UNSIGNED NOT NULL,\n    assigned_date DATE NOT NULL,\n    FOREIGN KEY (student_id) REFERENCES Students(student_id),\n    FOREIGN KEY (faculty_id) REFERENCES Faculties(faculty_id)\n);\nCREATE TABLE Events (\n    event_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    event_name VARCHAR(255) NOT NULL,\n    event_description TEXT,\n    event_start_time DATETIME NOT NULL,\n    event_end_time DATETIME NOT NULL,\n    location VARCHAR(255)\n);\nCREATE TABLE FinancialAid (\n    aid_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    student_id INT UNSIGNED NOT NULL,\n    semester_id INT UNSIGNED,\n    aid_type VARCHAR(100) NOT NULL,\n    amount DECIMAL(10, 2) NOT NULL,\n    award_date DATE NOT NULL,\n    FOREIGN KEY (student_id) REFERENCES Students(student_id),\n    FOREIGN KEY (semester_id) REFERENCES Semesters(semester_id)\n);\n```"
      }else if(formattedMessage==="2."){
        //Simple dummy 5 tables
        aiResponse = "```sqlCREATE DATABASE library_db;\nUSE library_db;\nCREATE TABLE Authors (\n    author_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(100) NOT NULL,\n    last_name VARCHAR(100) NOT NULL,\n    nationality VARCHAR(100),\n    birth_date DATE\n);\nCREATE TABLE Publishers (\n    publisher_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    publisher_name VARCHAR(255) NOT NULL UNIQUE,\n    address VARCHAR(255),\n    phone_number VARCHAR(50) UNIQUE\n);\nCREATE TABLE Books (\n    book_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    title VARCHAR(255) NOT NULL,\n    isbn VARCHAR(13) NOT NULL UNIQUE,\n    publication_year INT UNSIGNED,\n    genre VARCHAR(100),\n    publisher_id INT UNSIGNED NOT NULL,\n    author_id INT UNSIGNED NOT NULL,\n    CONSTRAINT fk_publisher\n    FOREIGN KEY (publisher_id) REFERENCES Publishers(publisher_id),\n    CONSTRAINT fk_author\n    FOREIGN KEY (author_id) REFERENCES Authors(author_id)\n);\nCREATE TABLE Members (\n    member_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(100) NOT NULL,\n    last_name VARCHAR(100) NOT NULL,\n    email VARCHAR(255) NOT NULL UNIQUE,\n    phone_number VARCHAR(50) UNIQUE,\n    registration_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP\n);\nCREATE TABLE Loans (\n    loan_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    book_id INT UNSIGNED NOT NULL,\n    member_id INT UNSIGNED NOT NULL,\n    loan_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n    due_date DATETIME NOT NULL,\n    return_date DATETIME,\n    CONSTRAINT fk_loan_book\n    FOREIGN KEY (book_id) REFERENCES Books(book_id),\n    CONSTRAINT fk_loan_member\n    FOREIGN KEY (member_id) REFERENCES Members(member_id)\n);\n```"
      }else if(formattedMessage==="3."){
        //More Simple dummy 3
        aiResponse = "```sqlCREATE DATABASE library_db;\nUSE library_db;\nCREATE TABLE Authors (\n    author_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    first_name VARCHAR(100) NOT NULL,\n    last_name VARCHAR(100) NOT NULL,\n    nationality VARCHAR(100),\n    birth_date DATE\n);\nCREATE TABLE Publishers (\n    publisher_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    publisher_name VARCHAR(255) NOT NULL UNIQUE,\n    address VARCHAR(255),\n    phone_number VARCHAR(50) UNIQUE\n);\nCREATE TABLE Books (\n    book_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,\n    title VARCHAR(255) NOT NULL,\n    isbn VARCHAR(13) NOT NULL UNIQUE,\n    publication_year INT UNSIGNED,\n    genre VARCHAR(100),\n    publisher_id INT UNSIGNED NOT NULL,\n    author_id INT UNSIGNED NOT NULL,\n    CONSTRAINT fk_publisher\n    FOREIGN KEY (publisher_id) REFERENCES Publishers(publisher_id),\n    CONSTRAINT fk_author\n    FOREIGN KEY (author_id) REFERENCES Authors(author_id)\n);\n```"
      }else{
        //Real Response
        aiResponse = await fetchGeminiResponse(apiMessage,apiKey);
        console.log("Response: ",aiResponse);
      }

      // Always extract SQL code and description separately
      // In query mode, don't filter to CREATE only
      const sqlCode = extractSQLCode(aiResponse, !isFinalized);
      let explanationOnly = removeCodeBlocks(aiResponse);
      let parsedTables = [];
      let parsedRelationships = [];
      
      // Handle finalized mode differently - store queries instead of updating schema
      if (isFinalized && sqlCode) {
        // In query mode, store the generated queries
        setGeneratedQueries(sqlCode);
      } else if (sqlCode && !isFinalized) {
        // Only update database code if not in finalized mode
        updateDatabaseCode(sqlCode);
        // Parse schema and relationships and update context
        const parsed = parseSQLToSchemaAndRelations(sqlCode);
        parsedTables = parsed.tables || [];
        // Convert relationships to parent→child direction for diagram rendering.
        // parseSQLToSchemaAndRelations returns child→parent (from child.table.col to parent.table.col)
        // We flip them so arrows go left→right from parent to child in the diagram.
        const relsParentToChild = (parsed.relationships || []).map(r => {
          const [fromTbl, fromCol] = (r.from || '').split('.'); // child
          const [toTbl, toCol] = (r.to || '').split('.');       // parent
          return { from: `${toTbl}.${toCol}`, to: `${fromTbl}.${fromCol}` };
        });
        parsedRelationships = relsParentToChild;
        updateDatabaseSchema({
          tables: parsedTables,
          relationships: parsedRelationships,
        });
      }
      
      // If no prose returned (likely only code), synthesize a concise summary
      if (!explanationOnly) {
        if (isFinalized) {
          // In query mode, show the SQL code as explanation if no prose
          explanationOnly = sqlCode ? `Here are the SQL queries:\n\n${sqlCode}` : "I generated the queries above.";
        } else {
          explanationOnly = buildSchemaSummary(parsedTables, parsedRelationships);
        }
      }
      setChat((prev) => [...prev, { role: "ai", text: explanationOnly }]);
    } catch (error) {
      setChat((prev) => [
        ...prev,
        { role: "ai", text: `Error: ${error.message}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const autoResize = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      // Reset height to auto to get the correct scrollHeight
      textarea.style.height = 'auto';
      
      // Calculate new height (with a maximum)
      const newHeight = Math.min(textarea.scrollHeight, 150);
      
      // Apply the new height
      textarea.style.height = `${newHeight}px`;
      
      // Adjust form padding if needed
      if (formRef.current) {
        const topPadding = 20;
        formRef.current.style.paddingTop = `${topPadding}px`;
      }
    }
  };

  useEffect(() => {
    if (registerInstructionHandler) {
      registerInstructionHandler(async (payload) => {
        // Accept both a plain string or { text, autoSend }
        const isObj = payload && typeof payload === 'object';
        const text = isObj ? (payload.text || '') : String(payload || '');
        const autoSend = isObj ? !!payload.autoSend : false;
  
        setMessage(text);
        if (textareaRef.current) textareaRef.current.focus();
  
        if (autoSend && text.trim()) {
          // Programmatically send to API using your existing flow
          await handleSubmit(null, text);
        }
      });
    }
  }, [registerInstructionHandler]);
    
  // Auto-resize textarea when message changes
  useEffect(() => {
    autoResize();
  }, [message]);

  // Initial focus on the textarea when component mounts
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  }, []);

  // Check if user has scrolled up to show/hide scroll down button
  useEffect(() => {
    const handleScroll = () => {
      if (chatContainerRef.current) {
        const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
        // Show button when scrolled up, hide when at the bottom
        // Using a small threshold (10px) to account for rounding errors
        const isAtBottom = scrollHeight - scrollTop - clientHeight <= 10;
        setShowScrollDown(!isAtBottom);
      }
    };

    const container = chatContainerRef.current;
    if (container) {
      container.addEventListener('scroll', handleScroll);
      // Initial check
      handleScroll();
    }

    return () => {
      if (container) {
        container.removeEventListener('scroll', handleScroll);
      }
    };
  }, [chat]); // Re-run when chat changes

  // Smooth scroll to bottom when chat updates
  useEffect(() => {
    if (messagesEndRef.current) {
      // Use a small timeout to ensure DOM has updated
      setTimeout(() => {
        messagesEndRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'end',
        });
      }, 100);
    }
  }, [chat]);

  // Add wheel event listener for smoother scrolling
  useEffect(() => {
    const handleWheel = (e) => {
      if (chatContainerRef.current) {
        const scrollAmount = e.deltaY * 1.5; // Increase scroll speed
        chatContainerRef.current.scrollTop += scrollAmount;
        
        if (e.deltaY !== 0) {
          e.preventDefault(); // Prevent default only when actually scrolling
        }
      }
    };

    const container = chatContainerRef.current;
    if (container) {
      container.addEventListener('wheel', handleWheel, { passive: false });
    }

    return () => {
      if (container) {
        container.removeEventListener('wheel', handleWheel);
      }
    };
  }, []);

  const handleOptionClick = (option) => {
    let promptText = '';
    
    switch(option) {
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
    
    // Use setTimeout to ensure the state is updated before focusing and resizing
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        autoResize();
      }
    }, 0);
  };

  // Function to format AI messages in a well-formatted manner
  const formatAIMessage = (text) => {
    // Remove markdown bold/italic and replace with plain text
    let formatted = text
      .replace(/\*\*(.*?)\*\*/g, '$1') // Remove bold
      .replace(/\*(.*?)\*/g, '$1') // Remove italic
      .replace(/__([^_]+)__/g, '$1') // Remove underline
      .replace(/`([^`]+)`/g, '$1') // Remove inline code
      .replace(/^- /gm, '• ') // Convert markdown list to bullet
      .replace(/\n\s*\n/g, '\n') // Remove extra newlines
      .replace(/\*\s+/g, '• ') // Convert * to bullet
      .replace(/\n\s*\*/g, '\n• ') // Convert * at line start
      .replace(/\n\s*\d+\.\s+/g, '\n• ') // Convert numbered list to bullet
      .replace(/\*\*Tables\*\*/g, 'Tables') // Remove markdown bold from Tables
      .replace(/Tables:/g, 'Tables:'); // Ensure Tables is plain text

    // Headings: Convert markdown headings to <h3>
    formatted = formatted.replace(/^#+\s*(.+)$/gm, (m, p1) => `<h3>${p1}</h3>`);

    // Lists: Convert bullet points to <ul><li>
    if (formatted.includes('•')) {
      const lines = formatted.split('\n');
      let inList = false;
      let listItems = [];
      let result = [];
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('•')) {
          inList = true;
          listItems.push(<li key={`li-${idx}`}>{trimmed.substring(1).trim()}</li>);
        } else {
          if (inList) {
            result.push(<ul key={`ul-${idx}`}>{listItems}</ul>);
            listItems = [];
            inList = false;
          }
          // Headings
          if (trimmed.startsWith('<h3>')) {
            result.push(<div key={`h3-${idx}`} dangerouslySetInnerHTML={{ __html: trimmed }} />);
          } else if (trimmed !== '') {
            result.push(<span key={`text-${idx}`}>{trimmed}</span>);
          } else if (result.length > 0) {
            result.push(<br key={`br-${idx}`} />);
          }
        }
      });
      if (inList && listItems.length > 0) {
        result.push(<ul key="ul-final">{listItems}</ul>);
      }
      return result;
    }

    // Headings: Convert markdown headings to <h3>
    if (formatted.includes('<h3>')) {
      return formatted.split('\n').map((line, i) =>
        line.startsWith('<h3>')
          ? <div key={`h3-${i}`} dangerouslySetInnerHTML={{ __html: line }} />
          : <span key={`text-${i}`}>{line}</span>
      );
    }

    // Otherwise, return text with line breaks
    return formatted.split('\n').map((line, i) => (
      <React.Fragment key={i}>
        {line}
        {i < formatted.split('\n').length - 1 && <br />}
      </React.Fragment>
    ));
  };

  // Check if message is large (more than 50 characters or contains multiple lines)
  const isLargeMessage = (text) => {
    return text.length > 50 || text.includes('\n');
  };


  // Handle scroll to bottom button click
  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'end'
      });
    }
  };

  return (
    <div className="chatbox-container">
      {chat.length > 0 ? (
        <div className="chat-messages-container" ref={chatContainerRef}>
          <div className="chat-messages">
            {chat.map((msg, idx) => (
              <div 
                key={idx} 
                className={`message-container ${msg.role === 'user' ? 
                  (isLargeMessage(msg.text) ? 'user-message large-message' : 'user-message') : 
                  'ai-message'}`}
              >
                <div className="message-bubble">
                  {/* Only show explanation/description for AI messages, code will appear in MigrationSection */}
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
      
      

      <div className="chatbox-input-area">
        {isFinalized && (
          <div className="finalized-mode-indicator">
            <span className="indicator-icon">✓</span>
            Query Mode Active - Ask questions about your database
          </div>
        )}
        {(chat.length === 0 && apiKey) && (
          <>
            <div className="chatbox-header">
              <h2>What would you like to create?</h2>
              <p className="chatbox-description">
                Describe what you want to build and add any specific database requirements.
              </p>
            </div>
            <div className="option-buttons">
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
          className={`scroll-to-bottom-btn ${showScrollDown && chat.length > 0 ? 'visible' : ''}`}
          onClick={scrollToBottom}
          aria-label="Scroll to bottom"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
            <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z"/>
          </svg>
        </button>
        <ApiKeyInlineButton setKey={setApiKey}/>
        <form className="chatbox-form" ref={formRef} onSubmit={handleSubmit}>
          <div className="chatbox-content">
            <textarea
              ref={textareaRef}
              className="chatbox-input"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Message AI or write SQL"
              onKeyDown={handleKeyDown}
              rows="1"
              disabled={loading||!apiKey}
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
    </div>
  );
};

export default ChatBox;