import time
import string
from rich.console import Console
from rich.table import Table
from rich.progress import track
from rich import box
import itertools

console = Console()

def measure_growth():
    charset = string.ascii_lowercase
    lengths = [1, 2, 3, 4] # Lengths to test for demo
    results = []

    console.print("[bold cyan]SECURITY ANALYSIS: Exponential Growth of Search Space[/bold cyan]\n")
    
    for length in lengths:
        target = "a" * length
        start_time = time.perf_counter()
        attempts = 0
        
        # Simulating Brute Force
        for guess in itertools.product(charset, repeat=length):
            attempts += 1
            if "".join(guess) == target:
                break
        
        duration = time.perf_counter() - start_time
        space = len(charset)**length
        results.append((length, attempts, duration, space))

    # Growth Table
    table = Table(title="[bold blue]Search Space Complexity Growth[/bold blue]", box=box.SIMPLE_HEAD, show_edge=False)
    table.add_column("Length", style="black")
    table.add_column("Total Space", justify="right", style="blue")
    table.add_column("Attempts", justify="right", style="black")
    table.add_column("Time (s)", justify="right", style="green")

    for l, att, dur, sp in results:
        table.add_row(str(l), f"{sp:,}", f"{att:,}", f"{dur:.6f}")

    console.print(table)
    console.print("\n[bold blue]Finding:[/bold blue] [black]Length growth correlates to exponential search space increases.[/]")

if __name__ == "__main__":
    measure_growth()
