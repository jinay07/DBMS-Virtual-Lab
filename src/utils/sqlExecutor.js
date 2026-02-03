class SQLExecutor {
  constructor() {
    this.tables = {};
    this.relationships = [];
    this.indexes = {};
    this.errors = [];
    this.currentDatabase = null;
  }

  execute(sql) {
    if (!sql || typeof sql !== 'string') {
      return this.getResult();
    }

    this.reset();
    this.errors = [];

    const statements = this.splitStatements(sql);

    statements.forEach((stmt, index) => {
      try {
        this.executeStatement(stmt.trim());
      } catch (error) {
        console.error(`[SQL Executor] Error executing statement ${index + 1}:`, error.message);
        console.error(`[SQL Executor] Statement:`, stmt.trim());
        this.errors.push({
          statement: stmt.substring(0, 100) + (stmt.length > 100 ? '...' : ''),
          error: error.message,
          line: index + 1
        });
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

      // Handle block comments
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

      // Handle line comments
      if (!inBlockComment && !inQuote && char === '-' && nextChar === '-') {
        inComment = true;
        i++;
        continue;
      }

      if (inComment && (char === '\n' || char === '\r')) {
        inComment = false;
        current += ' '; // Replace newline after comment with space
        continue;
      }

      if (inComment) continue;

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

      // Handle statement terminator
      if (char === ';') {
        const trimmed = current.replace(/\s+/g, ' ').trim();
        if (trimmed) {
          statements.push(trimmed);
        }
        current = '';
      } else if (char === '\n' || char === '\r') {
        // Convert newlines to spaces to preserve multi-line statements
        current += ' ';
      } else {
        current += char;
      }
    }

    // Add final statement if exists
    const trimmed = current.replace(/\s+/g, ' ').trim();
    if (trimmed) {
      statements.push(trimmed);
    }

    return statements;
  }

  executeStatement(stmt) {
    if (!stmt) return;

    const upper = stmt.toUpperCase().trim();

    // Skip empty statements and comments
    if (!upper || upper.startsWith('--') || upper.startsWith('/*')) {
      return;
    }

    // Normalize extra whitespace in CREATE TABLE statements
    const normalizedStmt = stmt.replace(/\bcreate\s+table\b/gi, 'CREATE TABLE');

    if (normalizedStmt.toUpperCase().startsWith('CREATE DATABASE')) {
      this.executeCreateDatabase(normalizedStmt);
    } else if (normalizedStmt.toUpperCase().startsWith('USE')) {
      this.executeUse(normalizedStmt);
    } else if (normalizedStmt.toUpperCase().startsWith('CREATE TABLE')) {
      this.executeCreateTable(stmt); // Use original to preserve case for data types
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
      throw new Error(`Unsupported statement type: ${stmt.substring(0, 50)}...`);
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

    // Initialize index tracking for this table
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

          // Track this constraint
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
            // Named index
            indexName = uniqueMatch[1];
            cols = uniqueMatch[2];
          } else {
            // Unnamed index
            cols = uniqueMatch[1];
            indexName = null;
          }

          const columnsList = cols.split(',').map(c => c.trim().replace(/[`"]/g, ''));

          // Track this index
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
        const fkMatch = trimmed.match(/CONSTRAINT\s+`?(\w+)`?\s+FOREIGN\s+KEY\s*\(`?(\w+)`?\)\s+REFERENCES\s+`?(\w+)`?\s*\(`?(\w+)`?\)/i);
        if (fkMatch) {
          const constraintName = fkMatch[1];
          const fromCol = fkMatch[2];
          const toTable = fkMatch[3];
          const toCol = fkMatch[4];

          // Track this FK constraint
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
        this.relationships.push({
          from: `${tableName}.${fromCol}`,
          to: `${toTable}.${toCol}`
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

    // Preserve original case for data types and handle modifiers
    const originalType = type.replace(/\s+/g, ' ').trim();
    let preservedType = originalType;

    // Handle type modifiers like UNSIGNED, ZEROFILL, etc.
    const typeParts = originalType.split(/\s+/);
    const baseType = typeParts[0];
    const modifiers = typeParts.slice(1).join(' ');

    if (baseType.toUpperCase() === 'ENUM' || baseType.toUpperCase() === 'SET') {
      // Preserve ENUM/SET case and spacing exactly as provided
      preservedType = originalType;
    } else {
      // For regular types, convert to standard uppercase but preserve exact case for certain keywords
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

    // Check for inline UNIQUE constraint
    if (/\bUNIQUE\b/i.test(rest) && !/\bUNIQUE\s+KEY\b/i.test(rest)) {
      column.unique = true;

      // Track inline unique constraint - use column name as index name (standard MySQL behavior)
      if (!this.indexes[tableName]) {
        this.indexes[tableName] = [];
      }

      // Use the column name itself as the index name (matches MySQL behavior for inline UNIQUE)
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

    // Primary key columns are NOT NULL by default
    if (column.pk) column.nullable = false;

    return column;
  }

  executeAlterTable(stmt) {
    const match = stmt.match(/ALTER\s+TABLE\s+`?(\w+)`?\s+(.*)/i);
    if (!match) {
      throw new Error('Invalid ALTER TABLE syntax');
    }

    const tableName = match[1];
    const alterBody = match[2];

    if (!this.tables[tableName]) {
      throw new Error(`Table '${tableName}' does not exist`);
    }

    const table = this.tables[tableName];

    // Initialize index tracking if not exists
    if (!this.indexes[tableName]) {
      this.indexes[tableName] = [];
    }

    // Check order: more specific patterns first
    if (/ADD\s+(?:CONSTRAINT\s+`?\w+`?\s+)?UNIQUE\s*\(/i.test(alterBody)) {
      this.executeAddUniqueConstraint(table, alterBody, tableName);
    } else if (/ADD\s+(?:CONSTRAINT\s+`?\w+`?\s+)?FOREIGN\s+KEY/i.test(alterBody)) {
      this.executeAddForeignKey(table, alterBody, tableName);
    } else if (/ADD\s+(?:INDEX|KEY)/i.test(alterBody)) {
      this.executeAddIndexFromAlter(table, alterBody, tableName);
    } else if (/ADD\s+(?:COLUMN\s+)?`?(\w+)`?\s+[\w]/i.test(alterBody)) {
      this.executeAddColumn(table, alterBody, tableName);
    } else if (/DROP\s+FOREIGN\s+KEY/i.test(alterBody)) {
      this.executeDropForeignKey(table, alterBody, tableName);
    } else if (/DROP\s+INDEX/i.test(alterBody)) {
      this.executeDropIndexFromAlter(table, alterBody, tableName);
    } else if (/DROP\s+(?:COLUMN\s+)?`?(\w+)`?/i.test(alterBody)) {
      this.executeDropColumn(table, alterBody);
    } else if (/RENAME\s+(?:COLUMN\s+)?`?(\w+)`?\s+TO\s+`?(\w+)`?/i.test(alterBody)) {
      this.executeRenameColumn(table, alterBody);
    } else if (/MODIFY\s+(?:COLUMN\s+)?/i.test(alterBody)) {
      this.executeModifyColumn(table, alterBody);
    } else if (/RENAME\s+(?:TO\s+)?`?(\w+)`?/i.test(alterBody) && !/RENAME\s+COLUMN\b/i.test(alterBody)) {
      this.executeRenameTable(table, alterBody);
    } else if (/CHANGE\s+(?:COLUMN\s+)?/i.test(alterBody)) {
      this.executeChangeColumn(table, alterBody);
    } else {
      throw new Error(`Unsupported ALTER TABLE operation: ${alterBody.substring(0, 50)}...`);
    }
  }

  executeAddIndexFromAlter(table, body, tableName) {
    const match = body.match(/ADD\s+(?:INDEX|KEY)\s+`?(\w+)?`?\s*\(([^)]+)\)/i);
    if (!match) {
      // Try unnamed index pattern
      const matchUnnamed = body.match(/ADD\s+(?:INDEX|KEY)\s*\(([^)]+)\)/i);
      if (!matchUnnamed) {
        throw new Error('Invalid ADD INDEX syntax');
      }

      const columnsStr = matchUnnamed[1];
      const columns = columnsStr.split(',').map(c => {
        // Handle optional length syntax like address(255)
        return c.trim().split('(')[0].replace(/[`"]/g, '');
      });
      const indexName = `idx_${tableName}_${columns.join('_')}`;

      this.addIndexToTable(tableName, indexName, 'INDEX', columns);
      console.log(`[SQL Executor] Added INDEX '${indexName}' to ${tableName}`);
      return;
    }

    const indexName = match[1] || `idx_${tableName}_${Date.now()}`;
    const columnsStr = match[2];
    const columns = columnsStr.split(',').map(c => {
      // Handle optional length syntax like address(255)
      return c.trim().split('(')[0].replace(/[`"]/g, '');
    });

    this.addIndexToTable(tableName, indexName, 'INDEX', columns);
    console.log(`[SQL Executor] Added INDEX '${indexName}' to ${tableName}`);
  }

  addIndexToTable(tableName, indexName, type, columns) {
    // Check if this index already exists
    if (!this.indexes[tableName]) {
      this.indexes[tableName] = [];
    }

    const existingIndex = this.indexes[tableName].find(idx => idx.name === indexName);
    if (existingIndex) {
      console.warn(`[SQL Executor] Index '${indexName}' already exists on ${tableName}, skipping duplicate`);
      return;
    }

    this.indexes[tableName].push({
      name: indexName,
      type: type,
      columns: columns
    });
  }

  executeAddColumn(table, body, tableName) {
    const match = body.match(/ADD\s+(?:COLUMN\s+)?`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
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

  executeDropColumn(table, body) {
    const match = body.match(/DROP\s+(?:COLUMN\s+)?`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP COLUMN syntax');
    }

    const columnName = match[1];
    table.columns = table.columns.filter(col => col.name !== columnName);

    // Remove relationships involving this column
    this.relationships = this.relationships.filter(rel =>
      rel.from !== `${table.name}.${columnName}`
    );

    // Remove indexes involving this column
    const tableName = table.name;
    if (this.indexes[tableName]) {
      this.indexes[tableName] = this.indexes[tableName].filter(idx =>
        !idx.columns.includes(columnName)
      );
    }

    console.log(`[SQL Executor] Dropped column ${table.name}.${columnName}`);
  }

  executeRenameColumn(table, body) {
    const match = body.match(/RENAME\s+(?:COLUMN\s+)?`?(\w+)`?\s+TO\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid RENAME COLUMN syntax');
    }

    const oldName = match[1];
    const newName = match[2];

    const column = table.columns.find(col => col.name === oldName);
    if (column) {
      column.name = newName;
      console.log(`[SQL Executor] Renamed column ${table.name}.${oldName} to ${newName}`);

      // Update relationships
      this.relationships.forEach(rel => {
        if (rel.from === `${table.name}.${oldName}`) {
          rel.from = `${table.name}.${newName}`;
        }
        if (rel.to === `${table.name}.${oldName}`) {
          rel.to = `${table.name}.${newName}`;
        }
      });

      // Update indexes
      const tableName = table.name;
      if (this.indexes[tableName]) {
        this.indexes[tableName].forEach(idx => {
          const colIndex = idx.columns.indexOf(oldName);
          if (colIndex !== -1) {
            idx.columns[colIndex] = newName;
          }
        });
      }
    } else {
      console.warn(`[SQL Executor] Column '${oldName}' not found in table '${table.name}'`);
    }
  }

  executeModifyColumn(table, body) {
    const match = body.match(/MODIFY\s+(?:COLUMN\s+)?`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
    if (!match) {
      throw new Error('Invalid MODIFY COLUMN syntax');
    }

    const name = match[1];
    const type = match[2];
    const constraints = match[3] || '';

    const column = table.columns.find(col => col.name === name);
    if (column) {
      const newDef = this.parseColumnDef(`${name} ${type} ${constraints}`, table.name);
      if (newDef) {
        // Only update type and explicitly mentioned constraints
        column.type = newDef.type;
        column.defaultValue = newDef.defaultValue;
        column.identity = newDef.identity;

        // Update constraints only if explicitly mentioned in the ALTER statement
        if (constraints) {
          if (constraints.toUpperCase().includes('UNIQUE')) column.unique = newDef.unique;
          if (constraints.toUpperCase().includes('PRIMARY KEY')) column.pk = newDef.pk;
          if (constraints.toUpperCase().includes('NOT NULL') || constraints.toUpperCase().includes('NULL')) {
            column.nullable = newDef.nullable;
          }
        }
      }
    } else {
      console.warn(`[SQL Executor] Column '${name}' not found in table '${table.name}'`);
    }
  }

  executeRenameTable(table, body) {
    const match = body.match(/RENAME\s+(?:TO\s+)?`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid RENAME TABLE syntax');
    }

    const newName = match[1];
    const oldName = table.name;

    table.name = newName;

    // Update relationships
    this.relationships.forEach(rel => {
      if (rel.from.startsWith(`${oldName}.`)) {
        rel.from = rel.from.replace(`${oldName}.`, `${newName}.`);
      }
      if (rel.to.startsWith(`${oldName}.`)) {
        rel.to = rel.to.replace(`${oldName}.`, `${newName}.`);
      }
    });

    // Update indexes
    if (this.indexes[oldName]) {
      this.indexes[newName] = this.indexes[oldName];
      delete this.indexes[oldName];
    }

    delete this.tables[oldName];
    this.tables[newName] = table;
  }

  executeAddForeignKey(table, body, tableName) {
    const match = body.match(/ADD\s+(?:CONSTRAINT\s+`?(\w+)`?\s+)?FOREIGN\s+KEY\s*\(\s*`?(\w+)`?\s*\)\s+REFERENCES\s+`?(\w+)`?\s*\(\s*`?(\w+)`?\s*\)/i);
    if (!match) {
      throw new Error('Invalid ADD FOREIGN KEY syntax');
    }

    const constraintName = match[1];
    const fromCol = match[2];
    const toTable = match[3];
    const toCol = match[4];

    // Check if this constraint already exists
    const existingFK = this.indexes[tableName].find(idx =>
      idx.name === constraintName && idx.type === 'FOREIGN_KEY'
    );

    if (existingFK) {
      console.warn(`[SQL Executor] FOREIGN KEY constraint '${constraintName}' already exists on ${tableName}, skipping duplicate`);
      return;
    }

    // Track this FK constraint
    this.indexes[tableName].push({
      name: constraintName || `fk_${tableName}_${fromCol}`,
      type: 'FOREIGN_KEY',
      columns: [fromCol],
      references: { table: toTable, column: toCol }
    });

    this.relationships.push({
      from: `${tableName}.${fromCol}`,
      to: `${toTable}.${toCol}`,
      constraintName: constraintName
    });

    if (constraintName) {
      console.log(`[SQL Executor] Added FOREIGN KEY constraint '${constraintName}' from ${tableName}.${fromCol} to ${toTable}.${toCol}`);
    } else {
      console.log(`[SQL Executor] Added FOREIGN KEY from ${tableName}.${fromCol} to ${toTable}.${toCol}`);
    }
  }

  executeDropForeignKey(table, body, tableName) {
    const match = body.match(/DROP\s+FOREIGN\s+KEY\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP FOREIGN KEY syntax');
    }

    const constraintName = match[1];

    // Remove from indexes
    if (this.indexes[tableName]) {
      const fkIndex = this.indexes[tableName].findIndex(idx =>
        idx.name === constraintName && idx.type === 'FOREIGN_KEY'
      );

      if (fkIndex !== -1) {
        this.indexes[tableName].splice(fkIndex, 1);
      }
    }

    // Remove from relationships
    this.relationships = this.relationships.filter(rel =>
      rel.constraintName !== constraintName
    );

    console.log(`[SQL Executor] Dropped FOREIGN KEY constraint '${constraintName}' from ${tableName}`);
  }

  executeDropIndexFromAlter(table, body, tableName) {
    const match = body.match(/DROP\s+INDEX\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP INDEX syntax in ALTER TABLE');
    }

    const indexName = match[1];

    // Find and remove the index
    if (this.indexes[tableName]) {
      const indexIndex = this.indexes[tableName].findIndex(idx => idx.name === indexName);

      if (indexIndex !== -1) {
        const index = this.indexes[tableName][indexIndex];

        // If it's a UNIQUE index, remove unique constraint from affected columns
        if (index.type === 'UNIQUE') {
          index.columns.forEach(colName => {
            const column = table.columns.find(col => col.name === colName);
            if (column && column.unique) {
              column.unique = false;
              console.log(`[SQL Executor] Removed UNIQUE constraint from column ${tableName}.${colName}`);
            }
          });
        }

        // Remove the index
        this.indexes[tableName].splice(indexIndex, 1);
        console.log(`[SQL Executor] Dropped INDEX '${indexName}' from ${tableName}`);
      } else {
        console.warn(`[SQL Executor] INDEX '${indexName}' not found in ${tableName}`);
      }
    } else {
      console.warn(`[SQL Executor] No indexes found for table ${tableName}`);
    }
  }

  executeAddUniqueConstraint(table, body, tableName) {
    const match = body.match(/ADD\s+(?:CONSTRAINT\s+`?(\w+)`?\s+)?UNIQUE\s*\(([^)]+)\)/i);
    if (!match) {
      throw new Error('Invalid ADD UNIQUE CONSTRAINT syntax');
    }

    const constraintName = match[1];
    const columnsStr = match[2];
    const columns = columnsStr.split(',').map(c => c.trim().replace(/[`"]/g, ''));

    // Check if this constraint already exists
    const existingUnique = this.indexes[tableName].find(idx =>
      idx.name === constraintName && idx.type === 'UNIQUE'
    );

    if (existingUnique) {
      console.warn(`[SQL Executor] UNIQUE constraint '${constraintName}' already exists on ${tableName}, skipping duplicate`);
      return;
    }

    // Track this constraint
    const indexName = constraintName || `uq_${columns.join('_')}`;
    this.indexes[tableName].push({
      name: indexName,
      type: 'UNIQUE',
      columns: columns
    });

    columns.forEach(colName => {
      const column = table.columns.find(col => col.name === colName);
      if (column) {
        column.unique = true;
        if (constraintName) {
          console.log(`[SQL Executor] Added UNIQUE constraint '${constraintName}' to column ${tableName}.${colName}`);
        } else {
          console.log(`[SQL Executor] Added UNIQUE constraint to column ${tableName}.${colName}`);
        }
      } else {
        console.warn(`[SQL Executor] Column '${colName}' not found for UNIQUE constraint`);
      }
    });
  }

  executeChangeColumn(table, body) {
    const match = body.match(/CHANGE\s+(?:COLUMN\s+)?`?(\w+)`?\s+`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
    if (!match) {
      throw new Error('Invalid CHANGE COLUMN syntax');
    }

    const oldName = match[1];
    const newName = match[2];
    const type = match[3];
    const constraints = match[4] || '';

    const column = table.columns.find(col => col.name === oldName);
    if (column) {
      column.name = newName;
      const newDef = this.parseColumnDef(`${newName} ${type} ${constraints}`, table.name);
      if (newDef) {
        Object.assign(column, newDef);
      }
      console.log(`[SQL Executor] Changed column ${table.name}.${oldName} to ${newName}`);

      // Update relationships
      this.relationships.forEach(rel => {
        if (rel.from === `${table.name}.${oldName}`) {
          rel.from = `${table.name}.${newName}`;
        }
        if (rel.to === `${table.name}.${oldName}`) {
          rel.to = `${table.name}.${newName}`;
        }
      });

      // Update indexes
      const tableName = table.name;
      if (this.indexes[tableName]) {
        this.indexes[tableName].forEach(idx => {
          const colIndex = idx.columns.indexOf(oldName);
          if (colIndex !== -1) {
            idx.columns[colIndex] = newName;
          }
        });
      }
    } else {
      console.warn(`[SQL Executor] Column '${oldName}' not found in table '${table.name}'`);
    }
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

    // Track this index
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

    this.executeDropIndexFromAlter(this.tables[tableName], `DROP INDEX ${indexName}`, tableName);
  }

  executeTruncateTable(stmt) {
    const match = stmt.match(/TRUNCATE\s+TABLE\s+(?:IF\s+EXISTS\s+)?`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid TRUNCATE TABLE syntax');
    }
    // TRUNCATE only removes data, doesn't affect schema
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

    // Remove indexes
    if (this.indexes[tableName]) {
      delete this.indexes[tableName];
    }

    // Remove relationships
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
      indexes: { ...this.indexes } // Include index information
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