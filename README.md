# Algorithmic Cryptanalysis Workbench

## Project Overview
The Algorithmic Cryptanalysis Workbench is a high-performance simulation and visualization environment designed to demonstrate, analyze, and compare combinatorial search algorithms. The project focuses on the computational complexities of traversing massive state spaces, specifically in the context of string generation and password cryptanalysis. 

By utilizing varying degrees of constraints, heuristics, and dynamic memory allocations, the workbench contrasts standard algorithmic approaches against a novel, highly optimized algorithm known as Adaptive Hybrid Pruning (AHP).

## Implemented Algorithms

The workbench evaluates four distinct algorithms, measuring the required iterations, execution time, and mathematical reduction against the baseline worst-case scenario.

### 1. Brute Force (Iterative Exhaustive Search)
- **Complexity:** O(V^L) where V is the vocabulary size and L is the sequence length.
- **Methodology:** Traverses the entire combinatorial space lexicographically without any pruning or contextual awareness. It serves as the mathematical baseline for performance comparisons.

### 2. Backtracking (Depth-First Search with Prefix Pruning)
- **Complexity:** Reduced O(V^L) 
- **Methodology:** Generates sequences character by character. If the current prefix does not match the target vector, it immediately prunes the entire subsequent branch. This drastically reduces the total number of iterations.

### 3. Branch and Bound (Heuristic Constraint Pruning)
- **Complexity:** Heuristically bounded O(V^L)
- **Methodology:** Extends the Backtracking approach by applying frequency analysis to the character set. It sorts the vocabulary to prioritize digits and vowels before consonants. This allows the algorithm to reach the target sequence much faster in average-case scenarios.

### 4. Adaptive Hybrid Pruning (AHP)
- **Complexity:** Adaptive O(1) to O(V^L)
- **Methodology:** A novel algorithm designed for this project that combines four distinct optimization techniques:
  1. **Prefix Pruning:** Immediate termination of invalid branches.
  2. **Adaptive Positional Reordering:** Dynamically re-sorts the character set on the fly for every position based on the character class of the preceding match (e.g., if the previous character was a digit, it prioritizes digits for the current position).
  3. **Memoized Prefix Elimination:** Caches known dead-end prefixes in a hash set to instantly skip known-bad subtrees without redundant computation.
  4. **Early-Lock Deep-Dive:** Immediately commits to a valid character match and halts traversal of sibling nodes.

## System Architecture

The workbench is implemented across three distinct layers to provide both mathematical proof and visual representation.

### 1. Python Logic Engine (`daa_cracker.py`)
A terminal-based simulation utilizing the `rich` library for output formatting. It implements all four algorithms in pure Python, providing exact iteration counts, elapsed runtime metrics, and percentage-based savings for a given target vector.

### 2. High-Performance C Engine (`cracker.c`)
A low-level implementation designed for maximum computational efficiency. It calculates the exact mathematical index path of the algorithms to bypass massive recursive calls, allowing it to evaluate long target vectors instantaneously. 

### 3. WebGL Visualization Interface (`index.html`, `main.js`, `style.css`)
A browser-based analytical dashboard built with Three.js for 3D rendering and Chart.js for data visualization.
- **3D Render Engine:** Visualizes the iteration cycles as rotating blocks, locking states upon successful character matches.
- **Performance Matrix:** Live comparison panel calculating the exact iteration counts for the target vector across all algorithms.
- **Algorithmic Complexity Chart:** Logarithmic visualization demonstrating the exponential scaling of Brute Force versus the flattened trajectory of AHP.

## Installation and Execution

### Prerequisites
- Python 3.8+ (for the Python engine)
- GCC Compiler (for the C engine)
- Modern Web Browser with WebGL support (for the UI)

### Running the Python Engine
1. Install the required dependency:
   ```bash
   pip install rich
   ```
2. Execute the script:
   ```bash
   python daa_cracker.py
   ```

### Running the C Engine
1. Compile the source code:
   ```bash
   gcc cracker.c -o cracker
   ```
2. Execute the compiled binary:
   - On Windows: `.\cracker.exe`
   - On Unix/macOS: `./cracker`

### Running the Web Visualization
No local server is required. Open `index.html` directly in any modern web browser to access the graphical interface. 

## Project Documentation
For a complete mathematical breakdown of the algorithms, pseudocode, and benchmark results, refer to `PROJECT_DOCUMENTATION.md` included in the repository.
