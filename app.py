# app.py — Flask app + SQLite persistence in one simple file

import sqlite3
from flask import Flask, render_template, request, redirect
from dsa import MinHeap, UndoStack

app = Flask(__name__)
DB_NAME = "patients.db"

heap = MinHeap()
undo_stack = UndoStack()

def get_db():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn

def seed_demo_data():
    """Populates realistic clinical patients demonstrating all priority & tie-break cases."""
    demo = [
        ("Robert Davis", "Severe Chest Pain & Diaphoresis", 1),
        ("Sarah Connor", "Deep Arterial Laceration", 2),
        ("Michael Brown", "High Fever & Acute Migraine", 2),
        ("Emily Clark", "Closed Ankle Fracture", 3),
        ("David Wilson", "Seasonal Flu & Mild Cough", 3),
    ]
    with get_db() as conn:
        conn.execute("DELETE FROM patients")
        conn.executemany("INSERT INTO patients (name, symptom, priority) VALUES (?, ?, ?)", demo)
    load_heap()
    undo_stack.stack.clear()

def init_db():
    with get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS patients (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                symptom TEXT NOT NULL,
                priority INTEGER NOT NULL
            )
        """)
        count = conn.execute("SELECT COUNT(*) FROM patients").fetchone()[0]
        if count == 0:
            seed_demo_data()
        else:
            load_heap()

def load_heap():
    heap.heap.clear()
    with get_db() as conn:
        rows = conn.execute("SELECT id, name, symptom, priority FROM patients").fetchall()
        for row in rows:
            heap.insert(dict(row))

init_db()

@app.route("/")
def index():
    # 1. GET / — Show the form and the current priority queue
    patients = heap.get_all()
    return render_template("index.html", patients=patients, raw_heap=heap.heap)

@app.route("/add", methods=["POST"])
def add():
    # 2. POST /add — Add a patient to MinHeap, push to UndoStack, and save to SQLite
    name = request.form.get("name", "").strip()
    symptom = request.form.get("symptom", "").strip()
    priority = int(request.form.get("priority", 3))

    if name and symptom:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("INSERT INTO patients (name, symptom, priority) VALUES (?, ?, ?)", (name, symptom, priority))
        conn.commit()
        patient_id = cursor.lastrowid
        conn.close()

        patient = {"id": patient_id, "name": name, "symptom": symptom, "priority": priority}
        heap.insert(patient)
        undo_stack.push(patient)

    return redirect("/")

@app.route("/treat", methods=["POST"])
def treat():
    # 3. POST /treat — Remove highest-priority patient using extract_min() and delete from SQLite
    patient = heap.extract_min()
    if patient:
        conn = get_db()
        conn.execute("DELETE FROM patients WHERE id = ?", (patient["id"],))
        conn.commit()
        conn.close()
    return redirect("/")

@app.route("/undo", methods=["POST"])
def undo():
    # 4. POST /undo — Pop last added patient from UndoStack and remove from heap and SQLite
    patient = undo_stack.pop()
    if patient:
        heap.remove(patient["id"])
        conn = get_db()
        conn.execute("DELETE FROM patients WHERE id = ?", (patient["id"],))
        conn.commit()
        conn.close()
    return redirect("/")

@app.route("/reset", methods=["POST"])
def reset():
    # Reset database and memory to original 5 demo patients
    seed_demo_data()
    return redirect("/")

if __name__ == "__main__":
    app.run(debug=True)
