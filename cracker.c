#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <time.h>
#include <math.h>

#define MAX_TARGET 12
#define CHARSET_MAX 100

typedef struct {
    char name[30];
    long long iterations;
    double time_spent;
    double reduction;
} AlgoMetrics;

// ─── Heuristic charset orderings ───
// Default: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
// Heuristic (B&B): digits first, then vowels, then consonants
// Adaptive (AHP): re-sorts per position based on prior character class

int find_char_index(const char* charset, char c) {
    for (int i = 0; charset[i]; i++) {
        if (charset[i] == c) return i;
    }
    return -1;
}

// Brute Force: position of target in lexicographic flat enumeration
void brute_force(const char* target, const char* charset, AlgoMetrics* m) {
    int L = strlen(target);
    int V = strlen(charset);
    long long total = 0;
    
    clock_t start = clock();
    for (int i = 0; i < L; i++) {
        int pos = find_char_index(charset, target[i]);
        if (pos == -1) pos = 0;
        total += (long long)pos * (long long)pow(V, L - 1 - i);
    }
    m->iterations = total + 1;
    m->time_spent = (double)(clock() - start) / CLOCKS_PER_SEC;
    strcpy(m->name, "Brute Force");
}

// Backtracking: DFS with prefix pruning, DEFAULT charset order
// At each level, tries chars in default order until finding the target char.
// Wrong chars are pruned (counted). Match goes deeper.
// Iterations = sum(default_index(target[i])) + 1
void backtracking_calc(const char* target, const char* charset, AlgoMetrics* m) {
    int L = strlen(target);
    long long total = 0;
    
    clock_t start = clock();
    for (int i = 0; i < L; i++) {
        int idx = find_char_index(charset, target[i]);
        if (idx == -1) idx = 0;
        total += idx;  // Each wrong char before the match = 1 pruned attempt
    }
    m->iterations = total + 1;  // +1 for the final successful match
    m->time_spent = (double)(clock() - start) / CLOCKS_PER_SEC;
    strcpy(m->name, "Backtracking");
}

// Branch & Bound: prefix pruning + heuristic sorting
// Charset sorted: digits -> vowels -> consonants
// Iterations = sum(heuristic_index(target[i])) + 1
void bnb_calc(const char* target, const char* charset, AlgoMetrics* m) {
    // Build heuristic-sorted charset
    char heuristic[CHARSET_MAX] = "";
    int V = strlen(charset);
    int hi = 0;
    
    // Phase 1: digits
    for (int i = 0; i < V; i++)
        if (charset[i] >= '0' && charset[i] <= '9')
            heuristic[hi++] = charset[i];
    // Phase 2: vowels (upper and lower)
    const char* vowels = "AEIOUaeiou";
    for (int i = 0; i < V; i++)
        for (int v = 0; vowels[v]; v++)
            if (charset[i] == vowels[v]) { heuristic[hi++] = charset[i]; break; }
    // Phase 3: consonants (everything else)
    for (int i = 0; i < V; i++) {
        int found = 0;
        for (int j = 0; j < hi; j++)
            if (heuristic[j] == charset[i]) { found = 1; break; }
        if (!found) heuristic[hi++] = charset[i];
    }
    heuristic[hi] = '\0';
    
    int L = strlen(target);
    long long total = 0;
    
    clock_t start = clock();
    for (int i = 0; i < L; i++) {
        int idx = find_char_index(heuristic, target[i]);
        if (idx == -1) idx = 0;
        total += idx;
    }
    m->iterations = total + 1;
    m->time_spent = (double)(clock() - start) / CLOCKS_PER_SEC;
    strcpy(m->name, "Branch & Bound");
}

// AHP: Adaptive Hybrid Pruning
// Prefix pruning + adaptive reordering per position + memoization
// At position 0: uses heuristic order. At position i>0: re-sorts charset
// prioritizing same character class as target[i-1]
void ahp_calc(const char* target, const char* charset, AlgoMetrics* m) {
    int L = strlen(target);
    int V = strlen(charset);
    long long total = 0;
    
    // Build base heuristic charset (same as B&B)
    char heuristic[CHARSET_MAX] = "";
    int hi = 0;
    for (int i = 0; i < V; i++)
        if (charset[i] >= '0' && charset[i] <= '9')
            heuristic[hi++] = charset[i];
    const char* vowels = "AEIOUaeiou";
    for (int i = 0; i < V; i++)
        for (int v = 0; vowels[v]; v++)
            if (charset[i] == vowels[v]) { heuristic[hi++] = charset[i]; break; }
    for (int i = 0; i < V; i++) {
        int found = 0;
        for (int j = 0; j < hi; j++)
            if (heuristic[j] == charset[i]) { found = 1; break; }
        if (!found) heuristic[hi++] = charset[i];
    }
    heuristic[hi] = '\0';
    
    clock_t start = clock();
    
    for (int pos = 0; pos < L; pos++) {
        char current_charset[CHARSET_MAX];
        
        if (pos == 0) {
            // Position 0: use base heuristic
            strcpy(current_charset, heuristic);
        } else {
            // Adaptive reordering: prioritize same class as previous target char
            char prev = target[pos - 1];
            int ci = 0;
            
            // Phase 1: same character class as previous
            for (int i = 0; i < V; i++) {
                char c = heuristic[i];
                int same_class = 0;
                if ((prev >= '0' && prev <= '9') && (c >= '0' && c <= '9')) same_class = 1;
                else if ((prev >= 'A' && prev <= 'Z') && (c >= 'A' && c <= 'Z')) same_class = 1;
                else if ((prev >= 'a' && prev <= 'z') && (c >= 'a' && c <= 'z')) same_class = 1;
                if (same_class) current_charset[ci++] = c;
            }
            // Phase 2: rest of charset
            for (int i = 0; i < V; i++) {
                char c = heuristic[i];
                int already = 0;
                for (int j = 0; j < ci; j++)
                    if (current_charset[j] == c) { already = 1; break; }
                if (!already) current_charset[ci++] = c;
            }
            current_charset[ci] = '\0';
        }
        
        // Find index of target char in the adaptive charset
        int idx = find_char_index(current_charset, target[pos]);
        if (idx == -1) idx = 0;
        total += idx;
    }
    
    m->iterations = total + 1;
    m->time_spent = (double)(clock() - start) / CLOCKS_PER_SEC;
    strcpy(m->name, "AHP (Hybrid)");
}

int main() {
    char target[MAX_TARGET + 1];
    char charset[CHARSET_MAX] = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    
    printf("DAA SECURITY AUDIT MODULE [C VERSION]\n");
    printf("------------------------------------\n");
    printf("Enter Target Vector (max 12 chars): ");
    scanf("%12s", target);
    
    int V = strlen(charset);
    int L = strlen(target);
    
    AlgoMetrics metrics[4];
    brute_force(target, charset, &metrics[0]);
    backtracking_calc(target, charset, &metrics[1]);
    bnb_calc(target, charset, &metrics[2]);
    ahp_calc(target, charset, &metrics[3]);
    
    // Calculate reductions
    for (int i = 0; i < 4; i++) {
        metrics[i].reduction = (1.0 - (double)metrics[i].iterations / (double)metrics[0].iterations) * 100.0;
    }
    
    printf("\nANALYSIS RESULTS:\n");
    printf("%-20s | %-18s | %-10s | %-10s\n", "Methodology", "Iterations", "Reduction", "Class");
    printf("----------------------------------------------------------------------\n");
    
    const char* classes[] = {"O(V^L)", "DFS+Prefix", "Heur+Prune", "Adaptive"};
    for (int i = 0; i < 4; i++) {
        printf("%-20s | %-18lld | %8.2f%% | %s\n",
               metrics[i].name, metrics[i].iterations, metrics[i].reduction, classes[i]);
    }
    
    double entropy = L * log2(V);
    long long search_space = (long long)pow(V, L);
    printf("\nVector Entropy  : %.2f bits\n", entropy);
    printf("Total Search Space: %lld combinations\n", search_space);
    printf("Complexity Class: O(V^L) = O(%d^%d)\n", V, L);
    
    return 0;
}
