class SQLExecutor {
  constructor() {
    this.tables = {};
    this.relationships = [];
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
        const trimmed = current.trim();
        if (trimmed) {
          statements.push(trimmed);
        }
        current = '';
      } else {
        current += char;
      }
    }

    if (current.trim()) {
      statements.push(current.trim());
    }

    return statements;
  }

  executeStatement(stmt) {
    if (!stmt) return;

    const upper = stmt.toUpperCase().trim();

    if (upper.startsWith('CREATE DATABASE')) {
      this.executeCreateDatabase(stmt);
    } else if (upper.startsWith('USE')) {
      this.executeUse(stmt);
    } else if (upper.startsWith('CREATE TABLE')) {
      this.executeCreateTable(stmt);
    } else if (upper.startsWith('ALTER TABLE')) {
      this.executeAlterTable(stmt);
    } else if (upper.startsWith('DROP TABLE')) {
      this.executeDropTable(stmt);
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
      } else if (trimmed.match(/^(?:UNIQUE\s+(?:KEY\s+)?|UNIQUE\s*\()/i)) {
        const uniqueMatch = trimmed.match(/UNIQUE\s+(?:KEY\s+)?`?(\w+)`?\s*\(([^)]+)\)/i) ||
                           trimmed.match(/UNIQUE\s*\(([^)]+)\)/i);
        if (uniqueMatch) {
          const cols = uniqueMatch[2] || uniqueMatch[1];
          cols.split(',').forEach(col => tableLevelUnique.add(col.trim().replace(/[`"]/g, '')));
        }
      } else if (trimmed.match(/^FOREIGN\s+KEY/i)) {
        tableLevelFKs.push(trimmed);
      } else if (trimmed.match(/^(CONSTRAINT|INDEX|KEY|CHECK|FULLTEXT|SPATIAL)/i)) {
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

    const column = {
      name: name,
      type: type.toUpperCase(),
      pk: false,
      unique: false,
      nullable: true,
      identity: false,
      defaultValue: null
    };

    const upperRest = rest.toUpperCase();

    if (/\bPRIMARY\s+KEY\b/i.test(rest)) column.pk = true;
    if (/\bNOT\s+NULL\b/i.test(upperRest)) column.nullable = false;
    if (/\bUNIQUE\b/i.test(rest) && !/\bUNIQUE\s+KEY\b/i.test(rest)) column.unique = true;
    if (/\bIDENTITY\b/i.test(upperRest) || /\bAUTO_INCREMENT\b/i.test(upperRest)) column.identity = true;

    const defaultMatch = rest.match(/DEFAULT\s+(?:'([^']*)'|([^,\s]+))/i);
    if (defaultMatch) {
      column.defaultValue = defaultMatch[1] !== undefined ? defaultMatch[1] : defaultMatch[2];
    }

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

    // Check order: more specific patterns first
    if (/\bADD\s+CONSTRAINT\s+`?\w+`?\s+UNIQUE\s*\(/i.test(alterBody)) {
      this.executeAddUniqueConstraint(table, alterBody, tableName);
    } else if (/\bADD\s+(?:CONSTRAINT\s+`?\w+`?\s+)?FOREIGN\s+KEY/i.test(alterBody)) {
      this.executeAddForeignKey(table, alterBody, tableName);
    } else if (/\bADD\s+(?:COLUMN\s+)?`?(\w+)`?\s+[\w]/i.test(alterBody)) {
      this.executeAddColumn(table, alterBody, tableName);
    } else if (/\bDROP\s+(?:COLUMN\s+)?`?(\w+)`?/i.test(alterBody)) {
      this.executeDropColumn(table, alterBody);
    } else if (/\bRENAME\s+(?:COLUMN\s+)?`?(\w+)`?\s+TO\s+`?(\w+)`?/i.test(alterBody)) {
      this.executeRenameColumn(table, alterBody);
    } else if (/\bMODIFY\s+(?:COLUMN\s+)?/i.test(alterBody)) {
      this.executeModifyColumn(table, alterBody);
    } else if (/\bRENAME\s+(?:TO\s+)?`?(\w+)`?/i.test(alterBody) && !/\bRENAME\s+COLUMN\b/i.test(alterBody)) {
      this.executeRenameTable(table, alterBody);
    } else if (/\bCHANGE\s+(?:COLUMN\s+)?/i.test(alterBody)) {
      this.executeChangeColumn(table, alterBody);
    }
  }

  executeAddColumn(table, body, tableName) {
    const match = body.match(/\bADD\s+(?:COLUMN\s+)?`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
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
    const match = body.match(/\bDROP\s+(?:COLUMN\s+)?`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid DROP COLUMN syntax');
    }

    const columnName = match[1];
    table.columns = table.columns.filter(col => col.name !== columnName);

    this.relationships = this.relationships.filter(rel =>
      rel.from !== `${table.name}.${columnName}`
    );
    console.log(`[SQL Executor] Dropped column ${table.name}.${columnName}`);
  }

  executeRenameColumn(table, body) {
    const match = body.match(/\bRENAME\s+(?:COLUMN\s+)?`?(\w+)`?\s+TO\s+`?(\w+)`?/i);
    if (!match) {
      throw new Error('Invalid RENAME COLUMN syntax');
    }

    const oldName = match[1];
    const newName = match[2];

    const column = table.columns.find(col => col.name === oldName);
    if (column) {
      column.name = newName;
      console.log(`[SQL Executor] Renamed column ${table.name}.${oldName} to ${newName}`);

      this.relationships.forEach(rel => {
        if (rel.from === `${table.name}.${oldName}`) {
          rel.from = `${table.name}.${newName}`;
        }
      });
    } else {
      console.warn(`[SQL Executor] Column '${oldName}' not found in table '${table.name}'`);
    }
  }

  executeModifyColumn(table, body) {
    const match = body.match(/\bMODIFY\s+(?:COLUMN\s+)?`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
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
        Object.assign(column, newDef);
      }
    } else {
      console.warn(`[SQL Executor] Column '${name}' not found in table '${table.name}'`);
    }
  }

  executeRenameTable(table, body) {
    const match = body.match(/\bRENAME\s+(?:TO\s+)?`?(\w+)`?/i);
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

    delete this.tables[oldName];
    this.tables[newName] = table;
  }

  executeAddForeignKey(table, body, tableName) {
    const match = body.match(/\bADD\s+(?:CONSTRAINT\s+`?\w+`?\s+)?FOREIGN\s+KEY\s*\(`?(\w+)`?\)\s+REFERENCES\s+`?(\w+)`?\s*\(`?(\w+)`?\)/i);
    if (!match) {
      throw new Error('Invalid ADD FOREIGN KEY syntax');
    }

    const fromCol = match[1];
    const toTable = match[2];
    const toCol = match[3];

    this.relationships.push({
      from: `${tableName}.${fromCol}`,
      to: `${toTable}.${toCol}`
    });
    console.log(`[SQL Executor] Added FOREIGN KEY from ${tableName}.${fromCol} to ${toTable}.${toCol}`);
  }

  executeAddUniqueConstraint(table, body, tableName) {
    const match = body.match(/\bADD\s+(?:CONSTRAINT\s+`?(\w+)`?\s+)?UNIQUE\s*\(([^)]+)\)/i);
    if (!match) {
      throw new Error('Invalid ADD UNIQUE CONSTRAINT syntax');
    }

    const _constraintName = match[1]; // eslint-disable-next-line no-unused-vars
    const columnsStr = match[2];
    const columns = columnsStr.split(',').map(c => c.trim().replace(/[`"]/g, ''));

    columns.forEach(colName => {
      const column = table.columns.find(col => col.name === colName);
      if (column) {
        column.unique = true;
        if (_constraintName) {
          console.log(`[SQL Executor] Added UNIQUE constraint '${_constraintName}' to column ${tableName}.${colName}`);
        } else {
          console.log(`[SQL Executor] Added UNIQUE constraint to column ${tableName}.${colName}`);
        }
      } else {
        console.warn(`[SQL Executor] Column '${colName}' not found for UNIQUE constraint`);
      }
    });
  }

  executeChangeColumn(table, body) {
    const match = body.match(/\bCHANGE\s+(?:COLUMN\s+)?`?(\w+)`?\s+`?(\w+)`?\s+([^\s,]+(?:\([^)]+\))?)(.*)$/i);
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

      // Update relationships if column was renamed
      this.relationships.forEach(rel => {
        if (rel.from === `${table.name}.${oldName}`) {
          rel.from = `${table.name}.${newName}`;
        }
      });
    } else {
      console.warn(`[SQL Executor] Column '${oldName}' not found in table '${table.name}'`);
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

    this.relationships = this.relationships.filter(rel => 
      !rel.from.startsWith(`${tableName}.`) && !rel.to.startsWith(`${tableName}.`)
    );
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
      errors: [...this.errors]
    };
  }

  reset() {
    this.tables = {};
    this.relationships = [];
    this.errors = [];
    this.currentDatabase = null;
  }
}

export default SQLExecutor;