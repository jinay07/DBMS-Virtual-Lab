🧬 **DBMS Virtual Lab**

DBMS Virtual Lab is an AI-powered, interactive playground designed for students and developers to master relational database management systems. By blending natural language processing with dynamic visualizations, it transforms the complex process of database design and querying into an intuitive, hands-on experience.

---

## ✨ Core Features (The Lab Experience)

### 🤖 1. AI-Driven Schema Architect

Powered by Google’s Gemini AI, the Lab allows users to build entire databases using plain English.

* **Natural Language to DDL**

  * Describe your project (e.g., "A Slack-like messaging app with channels and direct messages").
  * The AI instantly generates compliant MySQL `CREATE TABLE` and `FOREIGN KEY` statements.

* **Iterative Design**

  * Refine your schema through conversation.
  * Ask the AI to:

    * "Add a status column to the users table."
    * "Create a many-to-many relationship between students and courses."
  * The system automatically handles the SQL logic and updates the schema.

---

### 🗺️ 2. Live Visual ER Diagrams

The Lab features a high-performance, interactive design canvas that visualizes your database in real-time.

* **Topological Auto-Layout**

  * Automatically organizes tables.
  * Draws relationship connectors.
  * Keeps complex schemas clean and readable.

* **Direct Canvas Editing**

  * Interact directly with the ER diagram.
  * You can:

    * Rename columns
    * Toggle constraints (`UNIQUE`, `NOT NULL`, `PRIMARY KEY`)
    * Drop fields using a context menu
  * Changes stay synchronized with the AI and SQL code.

* **Fluid UI**

  * Supports:

    * Panning
    * Zooming
    * Dragging tables
  * Includes smooth animations for a premium desktop-like experience.

---

### 💻 3. Intelligent SQL & Migration Engine

The application features a unique **Two-Mode System** to simulate professional database lifecycles.

* **Schema Design Mode**

  * Focus on building and evolving the database structure.
  * The system:

    * Validates SQL syntax
    * Tracks schema changes in real-time
    * Uses a custom-built SQL execution engine.

* **Finalized Query Mode**

  * Once the schema is ready, switch to Query Mode.
  * Ask AI questions like:

    * "Show me the top 5 students by grade."
  * The system generates:

    * `SELECT`
    * `JOIN`
    * `WHERE`
      queries automatically.

---

### 📜 4. Persistent Session History

Never lose track of your work.

* The **History Sidebar** allows you to:

  * Save multiple database projects.
  * Revisit past designs.
  * Review previous chat logs.
  * Restore different database states with a single click.

---

### 🌗 5. Professional-Grade UX/UI

A modern interface designed for comfortable long study sessions.

* **Dark Mode Support**

  * Sleek modern interface.
  * Curated color palette.
  * Inter typography optimized for readability.

* **Fully Responsive**

  * Works smoothly on:

    * Desktop
    * Tablets
    * Mobile devices
  * Dedicated mobile navigation ensures seamless learning anywhere.

---

## 🛠️ Technical Stack

* **Frontend**

  * React
  * Context API for state management
  * React Hooks for complex UI logic

* **AI Integration**

  * Seamless connection to **Google Gemini API**
  * Uses a secure backend proxy.

* **SQL Logic**

  * Custom-built **SQLExecutor**
  * In-memory schema tracking
  * SQL validation using **node-sql-parser**

* **Styling**

  * Vanilla CSS
  * Modern design approach including:

    * Glassmorphism
    * Responsive layouts
    * Clean aesthetic UI

---

## 🚀 How It Works

* **Speak**

  * Describe your database requirements to the AI.

* **Visualize**

  * Instantly view the generated ER diagram and SQL.

* **Refine**

  * Modify the schema through chat or directly on the diagram.

* **Finalize**

  * Switch to Query Mode and test your database with real-world questions.


