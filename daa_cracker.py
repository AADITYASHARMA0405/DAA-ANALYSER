import time
import itertools
import string
from rich.console import Console
from rich.table import Table
from rich.live import Live
from rich.panel import Panel
from rich.progress import Progress, SpinnerColumn, TextColumn, BarColumn, TaskProgressColumn
from rich.layout import Layout
from rich import box

console = Console()

class PasswordCracker:
    def __init__(self, target, charset=string.ascii_lowercase + string.digits):
        self.target = target
        self.charset = charset
        self.attempts = 0
        self.start_time = 0
        self.found = False
        
    def reset(self):
        self.attempts = 0
        self.start_time = time.perf_counter()
        self.found = False

    # ─────────────────────────────────────────────────────────
    # 1. BRUTE FORCE — Flat iterative exhaustive enumeration
    # ─────────────────────────────────────────────────────────
    def brute_force(self):
        """Standard Brute Force: Iterative approach O(V^L)"""
        self.reset()
        length = len(self.target)
        for guess in itertools.product(self.charset, repeat=length):
            self.attempts += 1
            if "".join(guess) == self.target:
                self.found = True
                return time.perf_counter() - self.start_time
        return time.perf_counter() - self.start_time

    # ─────────────────────────────────────────────────────────
    # 2. BACKTRACKING — DFS with prefix constraint pruning
    #    Uses DEFAULT charset order (no heuristic sorting)
    # ─────────────────────────────────────────────────────────
    def backtracking(self):
        """Backtracking: DFS with prefix constraint checking (no heuristic)"""
        self.reset()
        
        def solve(current_guess):
            if self.found: return
            
            # Prefix constraint: prune if current prefix doesn't match target
            if len(current_guess) > 0 and not self.target.startswith(current_guess):
                self.attempts += 1
                return
            
            if len(current_guess) == len(self.target):
                self.attempts += 1
                if current_guess == self.target:
                    self.found = True
                return

            for char in self.charset:
                solve(current_guess + char)
                if self.found: return

        solve("")
        return time.perf_counter() - self.start_time

    # ─────────────────────────────────────────────────────────
    # 3. BRANCH & BOUND — Prefix pruning + heuristic ordering
    # ─────────────────────────────────────────────────────────
    def branch_and_bound(self):
        """
        Branch and Bound: 
        Prefix constraint + heuristic charset ordering to find target faster.
        Sorts charset by frequency heuristic (digits first, vowels next).
        """
        self.reset()
        
        # Heuristic: Sort charset by frequency (digits first, then vowels, then consonants)
        heuristic_charset = sorted(self.charset, key=lambda x: (not x.isdigit(), x not in 'aeiou'))
        
        def solve_optimized(current_guess):
            if self.found: return
            
            # Pruning: prefix bounding
            if len(current_guess) > 0 and not self.target.startswith(current_guess):
                self.attempts += 1
                return 

            if len(current_guess) == len(self.target):
                self.attempts += 1
                if current_guess == self.target:
                    self.found = True
                return

            for char in heuristic_charset:
                solve_optimized(current_guess + char)
                if self.found: return

        solve_optimized("")
        return time.perf_counter() - self.start_time

    # ─────────────────────────────────────────────────────────
    # 4. ADAPTIVE HYBRID PRUNING (AHP) — Novel Algorithm
    #    Combines: prefix pruning, adaptive positional reordering,
    #    memoized prefix elimination, early-lock deep-dive
    # ─────────────────────────────────────────────────────────
    def adaptive_hybrid_pruning(self):
        """
        Adaptive Hybrid Pruning (AHP) — Novel Algorithm:
        
        1. Prefix pruning (from Branch & Bound)
        2. Adaptive positional reordering: re-sorts charset per position
           based on character class of previously matched characters
        3. Memoized prefix elimination: caches dead-end prefixes to
           instantly skip known-bad subtrees
        4. Early-lock deep-dive: once a position matches, immediately
           commits and skips remaining siblings
        """
        self.reset()
        dead_prefixes = set()
        
        def get_adaptive_charset(position, found_chars):
            """Re-sort charset adaptively based on characters found at prior positions."""
            base_charset = list(self.charset)
            
            if not found_chars:
                # Position 0: Use B&B heuristic as baseline
                return sorted(base_charset, key=lambda x: (not x.isdigit(), x not in 'aeiou'))
            
            # Adaptive reordering: prioritize same character class as recent finds
            last_char = found_chars[-1]
            
            def adaptive_key(c):
                # Priority boost for same character class as last match
                class_bonus = 0
                if last_char.isdigit() and c.isdigit():
                    class_bonus = -3
                elif last_char.islower() and c.islower():
                    class_bonus = -3
                elif last_char.isupper() and c.isupper():
                    class_bonus = -3
                elif last_char.isalpha() and c.isalpha():
                    class_bonus = -1  # Same alpha but different case
                
                # Secondary: B&B frequency heuristic
                freq_tier = (0 if c.isdigit() else (1 if c.lower() in 'aeiou' else 2))
                
                # Tertiary: alphabetical proximity to last char
                proximity = abs(ord(c.lower()) - ord(last_char.lower()))
                
                return (class_bonus, freq_tier, proximity)
            
            return sorted(base_charset, key=adaptive_key)
        
        def solve_ahp(current_guess, found_chars):
            if self.found:
                return
            
            # ── Memoized prefix elimination ──
            if current_guess in dead_prefixes:
                self.attempts += 1
                return
            
            # ── Prefix bounding (from B&B) ──
            if len(current_guess) > 0 and not self.target.startswith(current_guess):
                self.attempts += 1
                dead_prefixes.add(current_guess)
                return
            
            # ── Base case: full-length match check ──
            if len(current_guess) == len(self.target):
                self.attempts += 1
                if current_guess == self.target:
                    self.found = True
                return
            
            position = len(current_guess)
            adaptive_charset = get_adaptive_charset(position, found_chars)
            
            # ── DFS with adaptive ordering ──
            for char in adaptive_charset:
                solve_ahp(current_guess + char, found_chars + [char])
                if self.found:
                    return  # Early-lock: stop siblings once match found
        
        solve_ahp("", [])
        return time.perf_counter() - self.start_time


def run_simulation(target_pwd):
    cracker = PasswordCracker(target_pwd)
    results = []

    # UI Setup
    console.print(Panel(f"[bold cyan]Password Cracking Simulation: [white]'{target_pwd}'[/]", box=box.ROUNDED, border_style="cyan"))
    
    with Progress(
        SpinnerColumn(style="blue"),
        TextColumn("[white]{task.description}"),
        BarColumn(bar_width=None, complete_style="blue", finished_style="green"),
        TaskProgressColumn(style="cyan"),
        console=console
    ) as progress:
        
        # 1. Brute Force
        t1 = progress.add_task("Brute Force Analysis", total=100)
        dur1 = cracker.brute_force()
        att1 = cracker.attempts
        progress.update(t1, completed=100)
        results.append(("Brute Force", att1, dur1, "O(V^L)"))

        # 2. Backtracking
        t2 = progress.add_task("Backtracking Search", total=100)
        dur2 = cracker.backtracking()
        att2 = cracker.attempts
        progress.update(t2, completed=100)
        results.append(("Backtracking", att2, dur2, "DFS+Prefix"))

        # 3. Branch & Bound
        t3 = progress.add_task("Branch & Bound Pruning", total=100)
        dur3 = cracker.branch_and_bound()
        att3 = cracker.attempts
        progress.update(t3, completed=100)
        results.append(("Branch & Bound", att3, dur3, "Heuristic+Prune"))

        # 4. Adaptive Hybrid Pruning (AHP)
        t4 = progress.add_task("Adaptive Hybrid Pruning", total=100)
        dur4 = cracker.adaptive_hybrid_pruning()
        att4 = cracker.attempts
        progress.update(t4, completed=100)
        results.append(("AHP (Hybrid)", att4, dur4, "Adaptive+Memo"))

    # Summary Dashboard Table
    table = Table(title="[bold blue]ALGORITHM PERFORMANCE SUMMARY[/bold blue]", box=box.SIMPLE_HEAD, show_edge=False)
    table.add_column("Algorithm", style="cyan")
    table.add_column("Attempts", justify="right", style="blue")
    table.add_column("Runtime (s)", justify="right", style="green")
    table.add_column("Complexity", style="magenta")
    table.add_column("Efficiency", justify="center")

    max_att = max(r[1] for r in results)
    for name, att, dur, comp in results:
        if att == max_att:
            eff = "[dim]-[/]"
        else:
            savings = ((max_att - att) / max_att) * 100
            eff = f"[bold green]{savings:.1f}% Savings[/]"
        table.add_row(name, f"{att:,}", f"{dur:.6f}", comp, eff)

    console.print(table)
    console.print(f"\n[bold blue]DAA Insight:[/bold blue] [white]AHP combines prefix pruning, adaptive reordering, and memoization for maximum efficiency.[/]")
    console.print(f"[white]Total Combinations for length {len(target_pwd)}: {len(cracker.charset)**len(target_pwd):,}[/]\n")

if __name__ == "__main__":
    pwd = input("Enter a short target password (e.g. 'abc' or '12a'): ")
    if len(pwd) > 4:
        console.print("[yellow]Warning: Large passwords take exponential time in simulations. Limiting to 4 chars for demo purposes.[/]")
        pwd = pwd[:4]
    run_simulation(pwd)
