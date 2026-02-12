import { Parser } from 'node-sql-parser';

class SQLExecutor {
  constructor() {
    this.tables = {};
    this.relationships = [];
    this.indexes = {};
    this.errors = [];
    this.currentDatabase = null;
    this.parser = new Parser();
  }

  execute(sql) {
    if (!sql || typeof sql !== 'string') {
      return this.getResult();
    }

    this.reset();
    this.errors = [];

    const statements = this.splitStatements(sql);

    statements.forEach((stmt, index) => {
      const trimmedStmt = stmt.trim();
      if (!trimmedStmt) return;

      // 1. Syntax Validation (Pre-execution)
      try {
        // node-sql-parser works best when parsing one statement at a time
        this.parser.astify(trimmedStmt, { database: 'MySQL' });
      } catch (err) {
        console.warn(`[SQL Executor] Syntax error in statement ${index + 1}:`, err.message);
        this.errors.push({
          statement: trimmedStmt.substring(0, 200) + (trimmedStmt.length > 200 ? '...' : ''),
          error: `Syntax Error: ${err.message}`,
          line: index + 1,
          location: err.location
        });
        // We still try to execute it with our custom logic because the parser 
        // might not support some specific MySQL extensions or newer syntax 
        // that we might want to handle manually, or vice versa.
        // However, usually we should stop or mark it.
      }

      // 2. Logic Execution
      try {
        this.executeStatement(trimmedStmt);
      } catch (error) {
        // Only push if not already identified as a syntax error with the SAME message
        // to avoid duplicate error reports for the same statement
        const isDuplicate = this.errors.some(e => e.line === index + 1 && e.error.includes(error.message));
        if (!isDuplicate) {
          console.error(`[SQL Executor] Execution error in statement ${index + 1}:`, error.message);
          this.errors.push({
            statement: trimmedStmt.substring(0, 200) + (trimmedStmt.length > 200 ? '...' : ''),
            error: error.message,
            line: index + 1
          });
        }
      }
    });

    if (this.errors.length > 0) {
      console.warn(`[SQL Executor] Total errors: ${this.errors.length}`);
    }

    return this.getResult();
  }

  splitStatements(sql) {
    const statements = [];
    let current = '';
    let inQuote = false;
    let quoteChar = '';
    let inComment = false;
    let inBlockComment = false;

    for (let i = 0; i < sql.length; i++) {
      const char = sql[i];
      const nextChar = sql[i + 1];

      if (inBlockComment) {
        if (char === '*' && nextChar === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }

      if (!inBlockComment && char === '/' && nextChar === '*') {
        inBlockComment = true;
        i++;
        continue;
      }

      if (!inBlockComment && !inQuote && char === '-' && nextChar === '-') {
        inComment = true;
        i++;
        continue;
      }

      if (inComment && (char === '\n' || char === '\r')) {
        inComment = false;
        current += ' ';
        continue;
      }

      if (inComment) continue;

      if (!inQuote && (char === "'" || char === '"' || char === '`')) {
        inQuote = true;
        quoteChar = char;
        current += char;
        continue;
      }

      if (inQuote && char === quoteChar) {
        inQuote = false;
        current += char;
        continue;
      }

      if (inQuote) {
        current += char;
        continue;
      }

      if (char === ';') {
        const trimmed = current.replace(/\s+/g, ' ').trim();
        if (trimmed) {
          statements.push(trimmed);
        }
        current = '';
      } else if (char === '\n' || char === '\r') {
        current += ' ';
      } else {
        current += char;
      }
    }

    const trimmed = current.replace(/\s+/g, ' ').trim();
    if (trimmed) {
      statements.push(trimmed);
    }

    return statements;
  }

  executeStatement(stmt) {
    if (!stmt) return;

    const upper = stmt.toUpperCase().trim();

    if (!upper || upper.startsWith('--') || upper.startsWith('/*')) {
      return;
    }

    const normalizedStmt = stmt.replace(/\bcreate\s+table\b/gi, 'CREATE TABLE');

    if (normalizedStmt.toUpperCase().startsWith('CREATE DATABASE')) {
      this.executeCreateDatabase(normalizedStmt);
    } else if (normalizedStmt.toUpperCase().startsWith('USE')) {
      this.executeUse(normalizedStmt);
    } else if (normalizedStmt.toUpperCase().startsWith('CREATE TABLE')) {
      this.executeCreateTable(stmt);
    } else if (normalizedStmt.toUpperCase().startsWith('CREATE INDEX') || normalizedStmt.toUpperCase().startsWith('CREATE UNIQUE INDEX')) {
      this.executeCreateIndex(normalizedStmt);
    } else if (normalizedStmt.toUpperCase().startsWith('ALTER TABLE')) {
      this.executeAlterTable(normalizedStmt);
    } else if (normalizedStmt.toUpperCase().startsWith('DROP TABLE')) {
      this.executeDropTable(normalizedStmt);
    } else if (normalizedStmt.toUpperCase().startsWith('DROP INDEX')) {
      this.executeDropIndex(normalizedStmt);
    } else if (normalizedStmt.toUpperCase().startsWith('TRUNCATE TABLE')) {
      this.executeTruncateTable(normalizedStmt);
    } else {
      throw new Error(`Unsupported statement type: ${stmt.substring(0, 100)}...`);
    }
  }

  executeCreateDatabase(stmt) {
    const match = stmt.match(/CREATE\s+DATABASE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?(\w+)`?/i);
    if (match) {
      this.currentDatabase = match[1];
    }
  }

  executeUse(stmt) {
    const match = stmt.match(/USE\s+`?(\w+)`?/i);
    if (match) {
      this.currentDatabase = match[1];
    }
  }

  executeCreateTable(stmt) {
    const match = stmt.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?(\w+)`?\s*\(([\s\S]*)\)/i);
    if (!match) {
      throw new Error('Invalid CREATE TABLE syntax');
    }

    const tableName = match[1];
    const body = match[2];

    const table = {
      name: tableName,
      columns: []
    };

    if (!this.indexes[tableName]) {
      this.indexes[tableName] = [];
    }

    const lines = this.splitByComma(body);

    const tableLevelPK = new Set();
    const tableLevelUnique = new Set();
    const tableLevelFKs = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Skip CHECK constraints - MySQL parses them but doesn't enforce them in many versions
      if (trimmed.match(/^CONSTRAINT\s+`?\w+`?\s+CHECK\s*\(/i)) {
        console.log(`[SQL Executor] Skipping CHECK constraint (not enforced in schema): ${trimmed.substring(0, 50)}...`);
        continue;
      }

      if (trimmed.match(/^PRIMARY\s+KEY/i)) {
        const pkMatch = trimmed.match(/PRIMARY\s+KEY\s*\(([^)]+)\)/i);
        if (pkMatch) {
          pkMatch[1].split(',').forEach(col => tableLevelPK.add(col.trim().replace(/[`"]/g, '')));
        }
      } else if (trimmed.match(/^CONSTRAINT\s+`?\w+`?\s+UNIQUE\s*\(/i)) {
        const constraintMatch = trimmed.match(/CONSTRAINT\s+`?(\w+)`?\s+UNIQUE\s*\(([^)]+)\)/i);
        if (constraintMatch) {
          const constraintName = constraintMatch[1];
          const cols = constraintMatch[2].split(',').map(col => col.trim().replace(/[`"]/g, ''));

          this.indexes[tableName].push({
            name: constraintName,
            type: 'UNIQUE',
            columns: cols
          });

          cols.forEach(col => tableLevelUnique.add(col));
        }
      } else if (trimmed.match(/^(?:UNIQUE\s+(?:KEY\s+)?|UNIQUE\s*\()/i)) {
        const uniqueMatch = trimmed.match(/UNIQUE\s+(?:KEY\s+)?`?(\w+)`?\s*\(([^)]+)\)/i) ||
          trimmed.match(/UNIQUE\s*\(([^)]+)\)/i);
        if (uniqueMatch) {
          let indexName, cols;
          if (uniqueMatch[2]) {
            indexName = uniqueMatch[1];
            cols = uniqueMatch[2];
          } else {
            cols = uniqueMatch[1];
            indexName = null;
          }

          const columnsList = cols.split(',').map(c => c.trim().replace(/[`"]/g, ''));

          if (indexName) {
            this.indexes[tableName].push({
              name: indexName,
              type: 'UNIQUE',
              columns: columnsList
            });
          }

          columnsList.forEach(col => tableLevelUnique.add(col));
        }
      } else if (trimmed.match(/^CONSTRAINT\s+`?\w+`?\s+FOREIGN\s+KEY/i)) {
        const fkMatch = trimmed.match(/CONSTRAINT\s+`?(\w+)`?\s+FOREIGN\s+KEY\s*\(`?(\w+)`?\)\s+REFERENCES\s+`?(\w+)`?\s*\(`?(\w+)`?\)(.*)$/i);
        if (fkMatch) {
          const constraintName = fkMatch[1];
          const fromCol = fkMatch[2];
          const toTable = fkMatch[3];
          const toCol = fkMatch[4];
          // Ignore ON DELETE and ON UPDATE clauses in fkMatch[5] - we just parse the structure

          this.indexes[tableName].push({
            name: constraintName,
            type: 'FOREIGN_KEY',
            columns: [fromCol],
            references: { table: toTable, column: toCol }
          });

          this.relationships.push({
            from: `${tableName}.${fromCol}`,
            to: `${toTable}.${toCol}`,
            constraintName: constraintName
          });
        }
      } else if (trimmed.match(/^FOREIGN\s+KEY/i)) {
        tableLevelFKs.push(trimmed);
      } else if (trimmed.match(/^(INDEX|KEY|CHECK|FULLTEXT|SPATIAL)/i)) {
        continue;
      } else {
        const columnDef = this.parseColumnDef(trimmed, tableName);
        if (columnDef) {
          table.columns.push(columnDef);
        }
      }
    }

    table.columns.forEach(col => {
      if (tableLevelPK.has(col.name)) col.pk = true;
      if (tableLevelUnique.has(col.name)) col.unique = true;
    });

    tableLevelFKs.forEach(fkStmt => {
      const fkMatch = fkStmt.match(/FOREIGN\s+KEY\s*\(`?(\w+)`?\)\s+REFERENCES\s+`?(\w+)`?\s*\(`?(\w+)`?\)/i);
      if (fkMatch) {
        const fromCol = fkMatch[1];
        const toTable = fkMatch[2];
        const toCol = fkMatch[3];

        // Generate a constraint name for unnamed foreign keys
        // MySQL uses tablename_ibfk_1, tablename_ibfk_2, etc.
        // We need to find the next available number to avoid conflicts
        let counter = 1;
        let constraintName = `${tableName}_ibfk_${counter}`;

        // Check for existing constraints with the same base name
        while (this.indexes[tableName].some(idx => idx.name === constraintName)) {
          counter++;
          constraintName = `${tableName}_ibfk_${counter}`;
        }

        // Store the foreign key in indexes so it can be dropped later
        this.indexes[tableName].push({
          name: constraintName,
          type: 'FOREIGN_KEY',
          columns: [fromCol],
          references: { table: toTable, column: toCol }
        });

        this.relationships.push({
          from: `${tableName}.${fromCol}`,
          to: `${toTable}.${toCol}`,
          constraintName: constraintName
        });
      }
    });

    this.tables[tableName] = table;
  }

  parseColumnDef(line, tableName) {
    const match = line.match(/^`?(\w+)`?\s+([^\s(]+(?:\([^)]+\))?)(.*)$/i);
    if (!match) return null;

    const name = match[1];
    let type = match[2];
    const rest = match[3] || '';

    const originalType = type.replace(/\s+/g, ' ').trim();
    let preservedType = originalType;

    const typeParts = originalType.split(/\s+/);
    const baseType = typeParts[0];
    const modifiers = typeParts.slice(1).join(' ');

    if (baseType.toUpperCase() === 'ENUM' || baseType.toUpperCase() === 'SET') {
      preservedType = originalType;
    } else {
      const standardBaseType = baseType.toUpperCase();
      preservedType = modifiers ? `${standardBaseType} ${modifiers}` : standardBaseType;
    }

    const column = {
      name: name,
      type: preservedType,
      pk: false,
      unique: false,
      nullable: true,
      identity: false,
      defaultValue: null
    };

    const upperRest = rest.toUpperCase();

    if (/\bPRIMARY\s+KEY\b/i.test(rest)) column.pk = true;
    if (/\bNOT\s+NULL\b/i.test(upperRest)) column.nullable = false;

    if (/\bUNIQUE\b/i.test(rest) && !/\bUNIQUE\s+KEY\b/i.test(rest)) {
      column.unique = true;

      if (!this.indexes[tableName]) {
        this.indexes[tableName] = [];
      }

      this.indexes[tableName].push({
        name: name,
        type: 'UNIQUE',
        columns: [name]
      });
    }

    if (/\bIDENTITY\b/i.test(upperRest) || /\bAUTO_INCREMENT\b/i.test(upperRest)) column.identity = true;

    const defaultMatch = rest.match(/DEFAULT\s+(?:'([^']*)'|"([^"]*)"|([^,\s]+))/i);
    if (defaultMatch) {
      if (defaultMatch[1] !== undefined) {
        column.defaultValue = defaultMatch[1];
      } else if (defaultMatch[2] !== undefined) {
        column.defaultValue = defaultMatch[2];
      } else {
        const unquoted = defaultMatch[3];
        if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(unquoted) && unquoted !== 'NULL' && !unquoted.includes('CURRENT_')) {
          column.defaultValue = `'${unquoted}'`;
        } else {
          column.defaultValue = unquoted;
        }
      }
    }

    if (column.pk) column.nullable = false;

    return column;
  }

  /**
   * COMPLETELY REWRITTEN ALTER TABLE PARSER
   * Handles multiple operations in a single ALTER statement
   * Parses each operation independently
   */
  executeAlterTable(stmt) {
    const match = stmt.match(/ALTER\s+TABLE\s+`?(\w+)`?\s+(.*)/i);
    if (!match) {
      throw new Error('Invalid ALTER TABLE syntax');
    }

    const tableName = match[1];
    const alterBody = match[2].trim();

    if (!this.tables[tableName]) {
      throw new Error(`Table '${tableName}' does not exist`);
    }

    const table = this.tables[tableName];

    if (!this.indexes[tableName]) {
      this.indexes[tableName] = [];
    }

    // Split into individual alter operations (comma-separated)
    const operations = this.splitAlterOperations(alterBody);

    // Execute each operation
    operations.forEach((operation, idx) => {
      try {
        this.executeAlterOperation(table, operation.trim(), tableName);
      } catch (error) {
        console.error(`[SQL Executor] Error in ALTER operation ${idx + 1}: ${operation}`);
        throw error;
      }
    });
  }

  /**
   * Split ALTER TABLE body into individual operations
   * Handles commas that separate operations vs commas inside parentheses
   */
  splitAlterOperations(alterBody) {
    const operations = [];
    let current = '';
    let depth = 0;
    let inQuote = false;
    let quoteChar = '';

    for (let i = 0; i < alterBody.length; i++) {
      const char = alterBody[i];

      // Handle quotes
      if (!inQuote && (char === "'" || char === '"' || char === '`')) {
        inQuote = true;
        quoteChar = char;
        current += char;
        continue;
      }

      if (inQuote && char === quoteChar) {
        inQuote = false;
        current += char;
        continue;
      }

      if (inQuote) {
        current += char;
        continue;
      }

      // Track parentheses depth
      if (char === '(') {
        depth++;
        current += char;
      } else if (char === ')') {
        depth--;
        current += char;
      } else if (char === ',' && depth === 0) {
        // This comma separates operations
        if (current.trim()) {
          operations.push(current.trim());
        }
        current = '';
      } else {
        current += char;
      }
    }

    if (current.trim()) {
      operations.push(current.trim());
    }

    return operations;
  }

  /**
   * Execute a single ALTER operation
   * Uses precise pattern matching for each operation type
   */
  executeAlterOperation(table, operation, tableName) {
    const op = operation.trim();
    const opUpper = op.toUpperCase();

    // ADD operations - check most specific first
    if (/^ADD\s+CONSTRAINT\s+`?\w+`?\s+FOREIGN\s+KEY/i.test(op)) {
      this.handleAddForeignKey(table, op, tableName);
    }
    else if (/^ADD\s+CONSTRAINT\s+`?\w+`?\s+UNIQUE/i.test(op)) {
      this.handleAddUniqueConstraint(table, op, tableName);
    }
    else if (/^ADD\s+UNIQUE\s*\(/i.test(op)) {
      this.handleAddUniqueConstraint(table, op, tableName);
    }
    else if (/^ADD\s+UNIQUE\s+INDEX/i.test(op) || /^ADD\s+UNIQUE\s+KEY/i.test(op)) {
      this.handleAddUniqueIndex(table, op, tableName);
    }
    else if (/^ADD\s+(?:INDEX|KEY)\s/i.test(op)) {
      this.handleAddIndex(table, op, tableName);
    }
    else if (/^ADD\s+PRIMARY\s+KEY/i.test(op)) {
      this.handleAddPrimaryKey(table, op, tableName);
    }
    else if (/^ADD\s+(?:COLUMN\s+)?`?\w+`?\s+\w/i.test(op)) {
      this.handleAddColumn(table, op, tableName);
    }
    // DROP operations
    else if (/^DROP\s+CONSTRAINT\s+/i.test(op)) {
      this.handleDropConstraint(table, op, tableName);
    }
    else if (/^DROP\s+FOREIGN\s+KEY\s+/i.test(op)) {
      this.handleDropForeignKey(table, op, tableName);
    }
    else if (/^DROP\s+PRIMARY\s+KEY/i.test(op)) {
      this.handleDropPrimaryKey(table, op, tableName);
    }
    else if (/^DROP\s+(?:INDEX|KEY)\s+/i.test(op)) {
      this.handleDropIndex(table, op, tableName);
    }
    else if (/^DROP\s+(?:COLUMN\s+)?`?\w+`?/i.test(op)) {
      this.handleDropColumn(table, op, tableName);
    }
    // MODIFY/CHANGE/RENAME operations
    else if (/^CHANGE\s+(?:COLUMN\s+)?`?\w+`?\s+`?\w+`?\s/i.test(op)) {
      this.handleChangeColumn(table, op, tableName);
    }
    else if (/^MODIFY\s+(?:COLUMN\s+)?/i.test(op)) {
      this.handleModifyColumn(table, op, tableName);
    }
    else if (/^RENAME\s+COLUMN\s+/i.test(op)) {
      this.handleRenameColumn(table, op, tableName);
    }
    else if (/^RENAME\s+(?:TO\s+)?`?\w+`?/i.test(op)) {
      this.handleRenameTable(table, op, tableName);
    }
    else {
      throw new Error(`Unsupported ALTER TABLE operation: ${op.substring(0, 50)}...`);
    }
  }

  // ============= ADD OPERATIONS =============

  handleAddColumn(table, operation, tableName) {
    const match = operation.match(/ADD\s+(?:COLUMN\s+)?`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
    if (!match) {
      throw new Error('Invalid ADD COLUMN syntax');
    }

    const name = match[1];
    const type = match[2];
    const constraints = match[3] || '';

    const columnDef = this.parseColumnDef(`${name} ${type} ${constraints}`, tableName);
    if (columnDef) {
      table.columns.push(columnDef);
      console.log(`[SQL Executor] Added column ${tableName}.${name}`);
    }
  }

  handleAddIndex(table, operation, tableName) {
    // ADD INDEX idx_name (col1, col2)
    // ADD KEY idx_name (col1, col2)
    const match = operation.match(/ADD\s+(?:INDEX|KEY)\s+`?(\w+)`?\s*\(([^)]+)\)/i);
    if (!match) {
      throw new Error('Invalid ADD INDEX syntax');
    }

    const indexName = match[1];
    const columnsStr = match[2];
    const columns = columnsStr.split(',').map(c => c.trim().split('(')[0].replace(/[`"]/g, ''));

    this.addIndexToTable(tableName, indexName, 'INDEX', columns);
    console.log(`[SQL Executor] Added INDEX '${indexName}' to ${tableName}`);
  }

  handleAddUniqueIndex(table, operation, tableName) {
    // ADD UNIQUE INDEX idx_name (col1)
    // ADD UNIQUE KEY idx_name (col1)
    const match = operation.match(/ADD\s+UNIQUE\s+(?:INDEX|KEY)\s+`?(\w+)`?\s*\(([^)]+)\)/i);
    if (!match) {
      throw new Error('Invalid ADD UNIQUE INDEX syntax');
    }

    const indexName = match[1];
    const columnsStr = match[2];
    const columns = columnsStr.split(',').map(c => c.trim().replace(/[`"]/g, ''));

    this.addIndexToTable(tableName, indexName, 'UNIQUE', columns);

    columns.forEach(colName => {
      const column = table.columns.find(col => col.name === colName);
      if (column) column.unique = true;
    });

    console.log(`[SQL Executor] Added UNIQUE INDEX '${indexName}' to ${tableName}`);
  }

  handleAddUniqueConstraint(table, operation, tableName) {
    // ADD CONSTRAINT uq_name UNIQUE (col1, col2)
    // ADD UNIQUE (col1, col2)
    const match = operation.match(/ADD\s+(?:CONSTRAINT\s+`?(\w+)`?\s+)?UNIQUE\s*\(([^)]+)\)/i);
    if (!match) {
      throw new Error('Invalid ADD UNIQUE CONSTRAINT syntax');
    }

    const constraintName = match[1];
    const columnsStr = match[2];
    const columns = columnsStr.split(',').map(c => c.trim().replace(/[`"]/g, ''));

    // MySQL behavior: if no constraint name is provided and it's a single column,
    // the index name is the column name itself
    // For multiple columns without a name, use the first column name
    let indexName;
    if (constraintName) {
      indexName = constraintName;
    } else {
      // Match MySQL behavior: use first column name as index name
      indexName = columns[0];
    }

    const existingUnique = this.indexes[tableName].find(idx =>
      idx.name === indexName && idx.type === 'UNIQUE'
    );

    if (existingUnique) {
      throw new Error(`Duplicate key name '${indexName}'`);
    }

    this.indexes[tableName].push({
      name: indexName,
      type: 'UNIQUE',
      columns: columns
    });

    columns.forEach(colName => {
      const column = table.columns.find(col => col.name === colName);
      if (column) {
        column.unique = true;
      }
    });

    console.log(`[SQL Executor] Added UNIQUE constraint '${indexName}' to ${tableName}`);
  }

  handleAddForeignKey(table, operation, tableName) {
    const match = operation.match(/ADD\s+(?:CONSTRAINT\s+`?(\w+)`?\s+)?FOREIGN\s+KEY\s*\(\s*`?(\w+)`?\s*\)\s+REFERENCES\s+`?(\w+)`?\s*\(\s*`?(\w+)`?\s*\)(.*)$/i);
    if (!match) {
      throw new Error('Invalid ADD FOREIGN KEY syntax');
    }

    const constraintName = match[1];
    const fromCol = match[2];
    const toTable = match[3];
    const toCol = match[4];
    // Ignore ON DELETE and ON UPDATE clauses in match[5]

    // Generate constraint name if not provided
    // Use MySQL-style counter-based naming: tablename_ibfk_1, tablename_ibfk_2, etc.
    let fkName;
    if (constraintName) {
      fkName = constraintName;
    } else {
      let counter = 1;
      fkName = `${tableName}_ibfk_${counter}`;

      // Find next available number
      while (this.indexes[tableName].some(idx => idx.name === fkName)) {
        counter++;
        fkName = `${tableName}_ibfk_${counter}`;
      }
    }

    const existingFK = this.indexes[tableName].find(idx =>
      idx.name === fkName && idx.type === 'FOREIGN_KEY'
    );

    if (existingFK) {
      throw new Error(`Duplicate foreign key constraint name '${fkName}'`);
    }

    this.indexes[tableName].push({
      name: fkName,
      type: 'FOREIGN_KEY',
      columns: [fromCol],
      references: { table: toTable, column: toCol }
    });

    this.relationships.push({
      from: `${tableName}.${fromCol}`,
      to: `${toTable}.${toCol}`,
      constraintName: fkName
    });

    console.log(`[SQL Executor] Added FK '${fkName}' from ${tableName}.${fromCol} to ${toTable}.${toCol}`);
  }

  handleAddPrimaryKey(table, operation, tableName) {
    const match = operation.match(/ADD\s+PRIMARY\s+KEY\s*\(([^)]+)\)/i);
    if (!match) {
      throw new Error('Invalid ADD PRIMARY KEY syntax');
    }

    const columnsStr = match[1];
    const columns = columnsStr.split(',').map(c => c.trim().replace(/[`"]/g, ''));

    columns.forEach(colName => {
      const column = table.columns.find(col => col.name === colName);
      if (column) {
        column.pk = true;
        column.nullable = false;
      }
    });

    console.log(`[SQL Executor] Added PRIMARY KEY (${columns.join(', ')}) to ${tableName}`);
  }

  // ============= DROP OPERATIONS =============

  handleDropColumn(table, operation, tableName) {
    const match = operation.match(/DROP\s+(?:COLUMN\s+)?`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP COLUMN syntax');
    }

    const columnName = match[1];

    // Check if column exists
    const columnExists = table.columns.some(col => col.name === columnName);
    if (!columnExists) {
      throw new Error(`Can't DROP COLUMN '${columnName}'; check that it exists`);
    }

    table.columns = table.columns.filter(col => col.name !== columnName);

    this.relationships = this.relationships.filter(rel =>
      rel.from !== `${tableName}.${columnName}`
    );

    if (this.indexes[tableName]) {
      this.indexes[tableName] = this.indexes[tableName].filter(idx =>
        !idx.columns.includes(columnName)
      );
    }

    console.log(`[SQL Executor] Dropped column ${tableName}.${columnName}`);
  }

  handleDropIndex(table, operation, tableName) {
    // DROP INDEX idx_name
    // DROP KEY idx_name
    const match = operation.match(/DROP\s+(?:INDEX|KEY)\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP INDEX syntax');
    }

    const indexName = match[1];

    if (!this.indexes[tableName]) {
      throw new Error(`Can't DROP INDEX '${indexName}'; check that it exists`);
    }

    const indexIndex = this.indexes[tableName].findIndex(idx => idx.name === indexName);

    if (indexIndex === -1) {
      throw new Error(`Can't DROP INDEX '${indexName}'; check that it exists`);
    }

    const index = this.indexes[tableName][indexIndex];

    if (index.type === 'UNIQUE') {
      index.columns.forEach(colName => {
        const column = table.columns.find(col => col.name === colName);
        if (column && column.unique) {
          column.unique = false;
        }
      });
    }

    this.indexes[tableName].splice(indexIndex, 1);
    console.log(`[SQL Executor] Dropped INDEX '${indexName}' from ${tableName}`);
  }

  handleDropForeignKey(table, operation, tableName) {
    const match = operation.match(/DROP\s+FOREIGN\s+KEY\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP FOREIGN KEY syntax');
    }

    const constraintName = match[1];

    let fkExists = false;
    if (this.indexes[tableName]) {
      const fkIndex = this.indexes[tableName].findIndex(idx =>
        idx.name === constraintName && idx.type === 'FOREIGN_KEY'
      );

      if (fkIndex !== -1) {
        fkExists = true;
        this.indexes[tableName].splice(fkIndex, 1);
      }
    }

    // Also check in relationships (for FKs created without explicit constraint names)
    const relationshipExists = this.relationships.some(rel =>
      rel.constraintName === constraintName
    );

    if (!fkExists && !relationshipExists) {
      throw new Error(`Can't DROP FOREIGN KEY '${constraintName}'; check that it exists`);
    }

    this.relationships = this.relationships.filter(rel =>
      rel.constraintName !== constraintName
    );

    console.log(`[SQL Executor] Dropped FK '${constraintName}' from ${tableName}`);
  }

  handleDropConstraint(table, operation, tableName) {
    // Generic constraint drop (could be FK, UNIQUE, etc.)
    const match = operation.match(/DROP\s+CONSTRAINT\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP CONSTRAINT syntax');
    }

    const constraintName = match[1];

    if (this.indexes[tableName]) {
      const idx = this.indexes[tableName].findIndex(i => i.name === constraintName);
      if (idx !== -1) {
        this.indexes[tableName].splice(idx, 1);
      }
    }

    this.relationships = this.relationships.filter(rel =>
      rel.constraintName !== constraintName
    );

    console.log(`[SQL Executor] Dropped CONSTRAINT '${constraintName}' from ${tableName}`);
  }

  handleDropPrimaryKey(table, operation, tableName) {
    table.columns.forEach(col => {
      if (col.pk) {
        col.pk = false;
      }
    });

    console.log(`[SQL Executor] Dropped PRIMARY KEY from ${tableName}`);
  }

  // ============= MODIFY/CHANGE/RENAME OPERATIONS =============

  handleModifyColumn(table, operation, tableName) {
    const match = operation.match(/MODIFY\s+(?:COLUMN\s+)?`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
    if (!match) {
      throw new Error('Invalid MODIFY COLUMN syntax');
    }

    const name = match[1];
    const type = match[2];
    const constraints = match[3] || '';

    const column = table.columns.find(col => col.name === name);
    if (!column) {
      throw new Error(`Unknown column '${name}' in '${tableName}'`);
    }

    // If adding UNIQUE via MODIFY, first remove any existing UNIQUE indexes on this column
    if (constraints && constraints.toUpperCase().includes('UNIQUE')) {
      // Remove all UNIQUE indexes that include this column
      if (this.indexes[tableName]) {
        this.indexes[tableName] = this.indexes[tableName].filter(idx => {
          if (idx.type === 'UNIQUE' && idx.columns.includes(name)) {
            console.log(`[SQL Executor] Removing old UNIQUE index '${idx.name}' before MODIFY`);
            return false;
          }
          return true;
        });
      }
    }

    const newDef = this.parseColumnDef(`${name} ${type} ${constraints}`, tableName);
    if (newDef) {
      column.type = newDef.type;
      column.defaultValue = newDef.defaultValue;
      column.identity = newDef.identity;

      if (constraints) {
        if (constraints.toUpperCase().includes('UNIQUE')) column.unique = newDef.unique;
        if (constraints.toUpperCase().includes('PRIMARY KEY')) column.pk = newDef.pk;
        if (constraints.toUpperCase().includes('NOT NULL') || constraints.toUpperCase().includes('NULL')) {
          column.nullable = newDef.nullable;
        }
      }
    }
    console.log(`[SQL Executor] Modified column ${tableName}.${name}`);
  }

  handleChangeColumn(table, operation, tableName) {
    const match = operation.match(/CHANGE\s+(?:COLUMN\s+)?`?(\w+)`?\s+`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
    if (!match) {
      throw new Error('Invalid CHANGE COLUMN syntax');
    }

    const oldName = match[1];
    const newName = match[2];
    const type = match[3];
    const constraints = match[4] || '';

    const column = table.columns.find(col => col.name === oldName);
    if (!column) {
      throw new Error(`Unknown column '${oldName}' in '${tableName}'`);
    }

    column.name = newName;
    const newDef = this.parseColumnDef(`${newName} ${type} ${constraints}`, tableName);
    if (newDef) {
      Object.assign(column, newDef);
    }

    this.relationships.forEach(rel => {
      if (rel.from === `${tableName}.${oldName}`) {
        rel.from = `${tableName}.${newName}`;
      }
      if (rel.to === `${tableName}.${oldName}`) {
        rel.to = `${tableName}.${newName}`;
      }
    });

    if (this.indexes[tableName]) {
      this.indexes[tableName].forEach(idx => {
        const colIndex = idx.columns.indexOf(oldName);
        if (colIndex !== -1) {
          idx.columns[colIndex] = newName;
        }
      });
    }

    console.log(`[SQL Executor] Changed column ${tableName}.${oldName} to ${newName}`);
  }

  handleRenameColumn(table, operation, tableName) {
    const match = operation.match(/RENAME\s+(?:COLUMN\s+)?`?(\w+)`?\s+TO\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid RENAME COLUMN syntax');
    }

    const oldName = match[1];
    const newName = match[2];

    const column = table.columns.find(col => col.name === oldName);
    if (!column) {
      throw new Error(`Unknown column '${oldName}' in '${tableName}'`);
    }

    column.name = newName;

    this.relationships.forEach(rel => {
      if (rel.from === `${tableName}.${oldName}`) {
        rel.from = `${tableName}.${newName}`;
      }
      if (rel.to === `${tableName}.${oldName}`) {
        rel.to = `${tableName}.${newName}`;
      }
    });

    if (this.indexes[tableName]) {
      this.indexes[tableName].forEach(idx => {
        const colIndex = idx.columns.indexOf(oldName);
        if (colIndex !== -1) {
          idx.columns[colIndex] = newName;
        }
      });
    }

    console.log(`[SQL Executor] Renamed column ${tableName}.${oldName} to ${newName}`);
  }

  handleRenameTable(table, operation, tableName) {
    const match = operation.match(/RENAME\s+(?:TO\s+)?`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid RENAME TABLE syntax');
    }

    const newName = match[1];
    const oldName = table.name;

    table.name = newName;

    this.relationships.forEach(rel => {
      if (rel.from.startsWith(`${oldName}.`)) {
        rel.from = rel.from.replace(`${oldName}.`, `${newName}.`);
      }
      if (rel.to.startsWith(`${oldName}.`)) {
        rel.to = rel.to.replace(`${oldName}.`, `${newName}.`);
      }
    });

    if (this.indexes[oldName]) {
      this.indexes[newName] = this.indexes[oldName];
      delete this.indexes[oldName];
    }

    delete this.tables[oldName];
    this.tables[newName] = table;

    console.log(`[SQL Executor] Renamed table ${oldName} to ${newName}`);
  }

  // ============= HELPER METHODS =============

  addIndexToTable(tableName, indexName, type, columns) {
    if (!this.indexes[tableName]) {
      this.indexes[tableName] = [];
    }

    const existingIndex = this.indexes[tableName].find(idx => idx.name === indexName);
    if (existingIndex) {
      throw new Error(`Duplicate key name '${indexName}'`);
    }

    this.indexes[tableName].push({
      name: indexName,
      type: type,
      columns: columns
    });
  }

  executeCreateIndex(stmt) {
    const match = stmt.match(/CREATE\s+(UNIQUE\s+)?INDEX\s+`?(\w+)`?\s+ON\s+`?(\w+)`?\s*\(([^)]+)\)/i);
    if (!match) {
      throw new Error('Invalid CREATE INDEX syntax');
    }

    const isUnique = !!match[1];
    const indexName = match[2];
    const tableName = match[3];
    const columnsStr = match[4];

    if (!this.tables[tableName]) {
      throw new Error(`Table '${tableName}' does not exist`);
    }

    const table = this.tables[tableName];
    const columns = columnsStr.split(',').map(col => col.trim().replace(/[`"]/g, ''));

    if (!this.indexes[tableName]) {
      this.indexes[tableName] = [];
    }

    this.indexes[tableName].push({
      name: indexName,
      type: isUnique ? 'UNIQUE' : 'INDEX',
      columns: columns
    });

    columns.forEach(colName => {
      const column = table.columns.find(c => c.name === colName);
      if (column) {
        if (isUnique) {
          column.unique = true;
        }
      }
    });

    console.log(`[SQL Executor] Created ${isUnique ? 'UNIQUE ' : ''}INDEX '${indexName}' on ${tableName}(${columns.join(', ')})`);
  }

  executeDropIndex(stmt) {
    const match = stmt.match(/DROP\s+INDEX\s+`?(\w+)`?\s+ON\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP INDEX syntax');
    }

    const indexName = match[1];
    const tableName = match[2];

    if (!this.tables[tableName]) {
      throw new Error(`Table '${tableName}' does not exist`);
    }

    this.handleDropIndex(this.tables[tableName], `DROP INDEX ${indexName}`, tableName);
  }

  executeTruncateTable(stmt) {
    const match = stmt.match(/TRUNCATE\s+TABLE\s+(?:IF\s+EXISTS\s+)?`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid TRUNCATE TABLE syntax');
    }
  }

  executeDropTable(stmt) {
    const match = stmt.match(/DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP TABLE syntax');
    }

    const tableName = match[1];

    if (this.tables[tableName]) {
      delete this.tables[tableName];
    }

    if (this.indexes[tableName]) {
      delete this.indexes[tableName];
    }

    this.relationships = this.relationships.filter(rel =>
      !rel.from.startsWith(`${tableName}.`) && !rel.to.startsWith(`${tableName}.`)
    );

    console.log(`[SQL Executor] Dropped table ${tableName}`);
  }

  splitByComma(str) {
    const result = [];
    let current = '';
    let depth = 0;
    let inQuote = false;
    let quoteChar = '';

    for (let i = 0; i < str.length; i++) {
      const char = str[i];

      if (!inQuote && (char === "'" || char === '"' || char === '`')) {
        inQuote = true;
        quoteChar = char;
        current += char;
        continue;
      }

      if (inQuote && char === quoteChar) {
        inQuote = false;
        current += char;
        continue;
      }

      if (inQuote) {
        current += char;
        continue;
      }

      if (char === '(') {
        depth++;
        current += char;
      } else if (char === ')') {
        depth--;
        current += char;
      } else if (char === ',' && depth === 0) {
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }

    if (current.trim()) {
      result.push(current);
    }

    return result;
  }

  /**
   * Get schema metadata for AI context
   * Returns formatted information about tables, columns, and constraints
   * This allows AI to see auto-generated constraint names
   */
  getSchemaMetadata() {
    const metadata = {
      tables: [],
      constraints: []
    };

    // Build table information
    Object.values(this.tables).forEach(table => {
      const tableInfo = {
        name: table.name,
        columns: table.columns.map(col => ({
          name: col.name,
          type: col.type,
          isPrimaryKey: col.pk,
          isUnique: col.unique,
          isNullable: col.nullable,
          hasDefault: col.defaultValue !== null
        }))
      };
      metadata.tables.push(tableInfo);

      // Build constraint information for this table
      if (this.indexes[table.name]) {
        this.indexes[table.name].forEach(index => {
          const constraint = {
            table: table.name,
            name: index.name,
            type: index.type,
            columns: index.columns
          };

          // Add reference info for foreign keys
          if (index.type === 'FOREIGN_KEY' && index.references) {
            constraint.references = {
              table: index.references.table,
              column: index.references.column
            };
          }

          metadata.constraints.push(constraint);
        });
      }
    });

    return metadata;
  }

  /**
   * Format schema metadata as human-readable text for AI
   * This creates a concise summary that can be included in prompts
   */
  getSchemaMetadataText() {
    const metadata = this.getSchemaMetadata();

    if (metadata.tables.length === 0) {
      return '';
    }

    const lines = ['CURRENT SCHEMA:'];

    // List all tables
    const tableNames = metadata.tables.map(t => t.name).join(', ');
    lines.push(`Tables: ${tableNames}`);
    lines.push('');

    // List constraints by table
    metadata.tables.forEach(table => {
      const tableConstraints = metadata.constraints.filter(c => c.table === table.name);

      if (tableConstraints.length > 0) {
        lines.push(`${table.name}:`);

        tableConstraints.forEach(constraint => {
          if (constraint.type === 'FOREIGN_KEY') {
            const colsStr = constraint.columns.join(', ');
            const refTable = constraint.references.table;
            const refCol = constraint.references.column;
            lines.push(`  - Foreign Key: \`${constraint.name}\` (${colsStr} → ${refTable}.${refCol})`);
          } else if (constraint.type === 'UNIQUE') {
            const colsStr = constraint.columns.join(', ');
            lines.push(`  - Unique Constraint: \`${constraint.name}\` (${colsStr})`);
          } else if (constraint.type === 'INDEX') {
            const colsStr = constraint.columns.join(', ');
            lines.push(`  - Index: \`${constraint.name}\` (${colsStr})`);
          }
        });
      }
    });

    return lines.join('\n');
  }

  getResult() {
    const tables = Object.values(this.tables).map(table => ({
      name: table.name,
      columns: table.columns
    }));

    return {
      schema: {
        tables,
        relationships: [...this.relationships]
      },
      errors: [...this.errors],
      indexes: { ...this.indexes }
    };
  }

  reset() {
    this.tables = {};
    this.relationships = [];
    this.indexes = {};
    this.errors = [];
    this.currentDatabase = null;
  }
}

export default SQLExecutor;