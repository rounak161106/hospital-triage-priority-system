# Emergency Patient Queue

> **CS Data Structures Project** · Hospital Triage Priority System  
> Built with **Python 3, Flask, SQLite**, and plain **HTML / Jinja2 / CSS** (Zero external UI or JS frameworks).

---

## 1. Project Overview

**Emergency Patient Queue** is a hospital emergency triage system designed to demonstrate core Data Structures:
- **Binary Min-Heap (Priority Queue):** Schedules incoming emergency patients based on medical severity rather than simple arrival time.
- **LIFO Stack (Undo Stack):** Allows staff to undo recently admitted patients in $O(1)$ time without disrupting the queue.
- **SQLite Persistence:** Saves patient records across restarts.

---

## 2. Core Data Structures (`dsa.py`)

All data structures are implemented **from scratch without using `heapq` or external libraries**:

| Data Structure | Class | Operations | Time Complexity | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Binary Min-Heap** | `MinHeap` | `insert(patient)` | $O(\log n)$ | Adds patient and bubbles up |
| | | `extract_min()` | $O(\log n)$ | Treats highest-priority patient and bubbles down |
| | | `remove(id)` | $O(n)$ | Removes specific patient during Undo |
| | | `get_all()` | $O(n \log n)$ | Returns sorted queue for table display |
| **LIFO Stack** | `UndoStack` | `push(patient)` | $O(1)$ | Records recently added patient |
| | | `pop()` | $O(1)$ | Retrieves last added patient to reverse add |

### Priority & Tie-Breaking Rules
1. **Primary Rule (Clinical Urgency):**  
   - `Priority 1`: Critical (e.g., Chest Pain, Trauma) $\rightarrow$ Extracted First
   - `Priority 2`: Urgent (e.g., Deep Cuts, Severe Fever)
   - `Priority 3`: Normal (e.g., Cold, Sprain)
2. **Secondary Rule (Tie-Breaker):**  
   If two patients have the **same priority tier**, the patient who arrived earlier (smaller `id`) is treated first (**First-Come, First-Served / Stable Priority Queue**).

---

## 3. Project File Structure

```text
patient-queue/
├── .gitignore          # Ignores __pycache__/, venv/, *.db, *.png
├── README.md           # Project documentation and viva guide
├── requirements.txt    # Only Flask
├── dsa.py              # Custom MinHeap + UndoStack (~85 lines)
├── app.py              # Flask routes + SQLite persistence (~95 lines)
├── templates/
│   └── index.html      # Clean single-page user interface
└── static/
    └── style.css       # Clean dark minimal stylesheet
```

---

## 4. How to Run

### Step 1: Install Dependencies
```bash
pip install -r requirements.txt
```

### Step 2: Start the Web App
```bash
python app.py
```

### Step 3: Open in Browser
Visit **[http://127.0.0.1:5000](http://127.0.0.1:5000)**.

---

## 5. Built-in Demo Data & Viva Walkthrough

When you start the app or click **"↺ Reset Demo Data"**, 5 pre-configured patients load automatically:

| Position | Name | Priority | Symptom | Demonstration Point |
| :--- | :--- | :--- | :--- | :--- |
| **Root `[0]` (NEXT)** | Robert Davis | **P1 Critical** | Severe Chest Pain & Diaphoresis | **Highest Urgency First:** Extracted before all others. |
| **#2** | Sarah Connor | **P2 Urgent** | Deep Arterial Laceration | **Tie-Breaker Winner:** Same priority as Michael, but arrived earlier. |
| **#3** | Michael Brown | **P2 Urgent** | High Fever & Acute Migraine | **FIFO Stability:** Placed behind Sarah due to later arrival. |
| **#4** | Emily Clark | **P3 Normal** | Closed Ankle Fracture | Waits behind Critical and Urgent patients. |
| **#5** | David Wilson | **P3 Normal** | Seasonal Flu & Mild Cough | Tail of the priority queue. |

### Demonstration Steps
1. **Treat Patient:** Click **"Treat Next Patient"** $\rightarrow$ Robert Davis (P1) is removed; Sarah Connor (P2) is immediately promoted to `NEXT`.
2. **Add + Undo:** Add a new Critical patient $\rightarrow$ notice they jump to root `[0]`. Click **"Undo Last Add"** $\rightarrow$ the patient is popped from the stack and removed from the heap.
3. **Inspect Heap Array:** Look at the bottom box to see the contiguous array representation `[0]`, `[1]`, `[2]` and explain the parent/child index formulas (`parent = (i-1)//2`, `left = 2i+1`, `right = 2i+2`).
4. **Reset:** Click **"↺ Reset Demo Data"** anytime to restore the 5 demo patients.

---

## 6. Viva Cheat Sheet (Quick Answers)

- **Q: Why use a Min-Heap instead of a sorted list?**  
  *A:* Inserting into a sorted list takes $O(n)$ time because elements must shift. A binary min-heap inserts in $O(\log n)$ and extracts the minimum in $O(\log n)$, which is significantly faster and more scalable.
  
- **Q: How does Undo work when a critical patient jumps to the front of the queue?**  
  *A:* The **Heap** tracks *medical urgency* (who gets treated next), while the **Stack** tracks *chronological time* (who was added last). When you click Undo, the stack pops the last added patient, and `heap.remove(id)` deletes them from wherever they are in the tree.
  
- **Q: Is a binary heap stable by default?**  
  *A:* No, standard binary heaps do not guarantee arrival order for equal keys. In this project, we made it a **Stable Min-Heap** by adding a secondary tie-breaker comparison on arrival `id`.
