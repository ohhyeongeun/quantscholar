/-
  QuantScholarProofs.lean
  Machine-checked algebraic identities behind the QuantScholar quant engine
  (site/js/quant/). Each theorem names the engine function whose formula it
  covers. The theorems are stated over an arbitrary linearly ordered field,
  so they hold for the real numbers.

  SCOPE DISCLAIMER:
  These proofs verify the MATHEMATICS that the engine implements, not the
  JavaScript code and not floating-point arithmetic. The link to the code is
  made numerically by paper/scripts/validate.mjs, which checks the same
  identities on the engine's outputs. Formulas that need the normal CDF
  (Black-Scholes-Merton) or the exponential function are not formalized here.

  Author: Hyeon-Geun Oh (오현근)
  Affiliation: Department of Cadastral Science, Cheongju University
  ORCID: https://orcid.org/0009-0007-6327-2520
  License: Apache-2.0 (same as the repository code)
-/
import Mathlib.Algebra.Order.Field.Basic
import Mathlib.Algebra.BigOperators.Ring.Finset
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.LinearCombination
import Mathlib.Tactic.Positivity

-- Some theorems need only the field structure; the order assumptions stay in scope on purpose.
set_option linter.unusedSectionVars false

namespace QuantScholarProofs

open Finset

variable {α : Type*} [Field α] [LinearOrder α] [IsStrictOrderedRing α]

/-! ## 1. Option payoffs (`options.js`: `binomialPrice`, `parityGap`) -/

/-- Call payoff minus put payoff is the forward payoff, for every terminal price. -/
theorem payoff_parity (s K : α) : max (s - K) 0 - max (K - s) 0 = s - K := by
  rcases le_total K s with h | h
  · rw [max_eq_left (by linarith), max_eq_right (by linarith)]; ring
  · rw [max_eq_right (by linarith), max_eq_left (by linarith)]; ring

/-! ## 2. Cox-Ross-Rubinstein tree (`options.js`: `binomialPrice`) -/

/-- Risk-neutral up probability `p = (g - d) / (u - d)`, where `g = e^{(r-q)Δt}`. -/
def rnProb (u d g : α) : α := (g - d) / (u - d)

/-- `p` is a probability exactly when `d ≤ g ≤ u` (the no-arbitrage condition).
    The engine rejects the tree when `p` falls outside `[0, 1]`. -/
theorem rnProb_mem_iff {u d g : α} (hdu : d < u) :
    (0 ≤ rnProb u d g ∧ rnProb u d g ≤ 1) ↔ (d ≤ g ∧ g ≤ u) := by
  have h : 0 < u - d := sub_pos.mpr hdu
  unfold rnProb
  rw [le_div_iff₀ h, div_le_iff₀ h]
  constructor <;> rintro ⟨h₁, h₂⟩ <;> constructor <;> linarith

/-- Under `p`, the expected one-step gross move of the underlying is `g`. -/
theorem rnProb_martingale {u d g : α} (hdu : d < u) :
    rnProb u d g * u + (1 - rnProb u d g) * d = g := by
  have h : u - d ≠ 0 := sub_ne_zero.mpr (ne_of_gt hdu)
  unfold rnProb
  field_simp
  ring

/-- Backward induction for a European claim with terminal payoff `f`.
    `back k a b` is the value at the node reached by `a` up-moves and `b`
    down-moves when `k` steps remain; `disc = e^{-rΔt}`. -/
def back (S u d p disc : α) (f : α → α) : ℕ → ℕ → ℕ → α
  | 0, a, b => f (S * u ^ a * d ^ b)
  | k + 1, a, b =>
      disc * (p * back S u d p disc f k (a + 1) b + (1 - p) * back S u d p disc f k a (b + 1))

/-- The same recursion with early exercise (American claim). -/
def backAm (S u d p disc : α) (f : α → α) : ℕ → ℕ → ℕ → α
  | 0, a, b => f (S * u ^ a * d ^ b)
  | k + 1, a, b =>
      max (disc * (p * backAm S u d p disc f k (a + 1) b
          + (1 - p) * backAm S u d p disc f k a (b + 1)))
        (f (S * u ^ a * d ^ b))

/-- Backward induction is linear in the payoff. -/
theorem back_sub (S u d p disc : α) (f g : α → α) :
    ∀ k a b, back S u d p disc f k a b - back S u d p disc g k a b
      = back S u d p disc (fun s => f s - g s) k a b
  | 0, a, b => rfl
  | k + 1, a, b => by
      simp only [back]
      rw [← back_sub S u d p disc f g k (a + 1) b, ← back_sub S u d p disc f g k a (b + 1)]
      ring

/-- Closed form for the forward payoff `s - K` on the tree, with `G = p u + (1-p) d`. -/
theorem back_forward (S K u d p disc G : α) (hG : p * u + (1 - p) * d = G) :
    ∀ k a b, back S u d p disc (fun s => s - K) k a b
      = S * u ^ a * d ^ b * (disc * G) ^ k - K * disc ^ k
  | 0, a, b => by simp [back]
  | k + 1, a, b => by
      simp only [back]
      rw [back_forward S K u d p disc G hG k (a + 1) b,
        back_forward S K u d p disc G hG k a (b + 1), ← hG]
      ring

/-- **Put-call parity holds exactly on the CRR tree**, for any number of steps:
    `C - P = S (disc g)^n - K disc^n`. With `disc = e^{-rΔt}`, `g = e^{(r-q)Δt}`
    and `nΔt = T` this is `S e^{-qT} - K e^{-rT}`, the quantity `parityGap` uses. -/
theorem crr_put_call_parity {S K u d g disc : α} (hdu : d < u) (n : ℕ) :
    back S u d (rnProb u d g) disc (fun s => max (s - K) 0) n 0 0
      - back S u d (rnProb u d g) disc (fun s => max (K - s) 0) n 0 0
      = S * (disc * g) ^ n - K * disc ^ n := by
  rw [back_sub]
  have hpay : (fun s : α => max (s - K) 0 - max (K - s) 0) = fun s => s - K :=
    funext fun s => payoff_parity s K
  rw [hpay, back_forward S K u d (rnProb u d g) disc g (rnProb_martingale hdu)]
  simp

/-- The American value is never below the European value, when `p ∈ [0,1]`
    and `disc ≥ 0` (validation table: American put minus European put ≥ 0). -/
theorem american_ge_european {S u d p disc : α} (f : α → α)
    (hp0 : 0 ≤ p) (hp1 : p ≤ 1) (hdisc : 0 ≤ disc) :
    ∀ k a b, back S u d p disc f k a b ≤ backAm S u d p disc f k a b
  | 0, a, b => le_rfl
  | k + 1, a, b => by
      simp only [back, backAm]
      refine le_trans ?_ (le_max_left _ _)
      have h1 := american_ge_european (S := S) (u := u) (d := d) f hp0 hp1 hdisc k (a + 1) b
      have h2 := american_ge_european (S := S) (u := u) (d := d) f hp0 hp1 hdisc k a (b + 1)
      have hq : 0 ≤ 1 - p := by linarith
      apply mul_le_mul_of_nonneg_left _ hdisc
      exact add_le_add (mul_le_mul_of_nonneg_left h1 hp0) (mul_le_mul_of_nonneg_left h2 hq)

/-- The American value is never below immediate exercise. -/
theorem american_ge_intrinsic {S u d p disc : α} (f : α → α) :
    ∀ k a b, f (S * u ^ a * d ^ b) ≤ backAm S u d p disc f k a b
  | 0, a, b => le_rfl
  | k + 1, a, b => by simp only [backAm]; exact le_max_right _ _

/-! ## 3. Bonds (`bonds.js`: `bondPrice`, `yieldToMaturity`) -/

/-- Present value of `n` coupons `c` and face `F`, with per-period discount factor
    `v = 1/(1+y)`. -/
def bondPV (c F v : α) (n : ℕ) : α :=
  (∑ t ∈ range n, c * v ^ (t + 1)) + F * v ^ n

/-- **A par bond prices at face**: when the coupon equals the yield, the price is `F`. -/
theorem par_bond (F y : α) (hy : 1 + y ≠ 0) : ∀ n, bondPV (y * F) F (1 + y)⁻¹ n = F
  | 0 => by simp [bondPV]
  | n + 1 => by
      have ih := par_bond F y hy n
      unfold bondPV at ih ⊢
      rw [sum_range_succ]
      have hv : (1 + y)⁻¹ * (1 + y) = 1 := inv_mul_cancel₀ hy
      have hz : y * F * (1 + y)⁻¹ ^ (n + 1) + F * (1 + y)⁻¹ ^ (n + 1)
          - F * (1 + y)⁻¹ ^ n = 0 := by
        rw [pow_succ]; linear_combination (F * (1 + y)⁻¹ ^ n) * hv
      linear_combination ih + hz

/-- Price is monotone in the discount factor for nonnegative cash flows. -/
theorem bondPV_mono {c F v₁ v₂ : α} (hc : 0 ≤ c) (hF : 0 ≤ F) (hv : 0 ≤ v₁)
    (hle : v₁ ≤ v₂) (n : ℕ) : bondPV c F v₁ n ≤ bondPV c F v₂ n := by
  unfold bondPV
  exact add_le_add
    (sum_le_sum fun t _ => mul_le_mul_of_nonneg_left (pow_le_pow_left₀ hv hle _) hc)
    (mul_le_mul_of_nonneg_left (pow_le_pow_left₀ hv hle _) hF)

/-- Strictly monotone when the face is positive and there is at least one period. -/
theorem bondPV_strictMono {c F v₁ v₂ : α} (hc : 0 ≤ c) (hF : 0 < F) (hv : 0 ≤ v₁)
    (hlt : v₁ < v₂) {n : ℕ} (hn : n ≠ 0) : bondPV c F v₁ n < bondPV c F v₂ n := by
  unfold bondPV
  exact add_lt_add_of_le_of_lt
    (sum_le_sum fun t _ => mul_le_mul_of_nonneg_left (pow_le_pow_left₀ hv hlt.le _) hc)
    (mul_lt_mul_of_pos_left (pow_lt_pow_left₀ hlt hv hn) hF)

/-- **Price strictly falls as the yield rises** (for yields above -100%), so the
    yield that matches a given price is unique; this is what the bisection in
    `yieldToMaturity` relies on. -/
theorem bond_price_strictAnti_yield {c F y₁ y₂ : α} (hc : 0 ≤ c) (hF : 0 < F)
    (hy₁ : -1 < y₁) (hlt : y₁ < y₂) {n : ℕ} (hn : n ≠ 0) :
    bondPV c F (1 + y₂)⁻¹ n < bondPV c F (1 + y₁)⁻¹ n := by
  have h₁ : 0 < 1 + y₁ := by linarith
  have h₂ : 0 < 1 + y₂ := by linarith
  apply bondPV_strictMono hc hF (inv_nonneg.mpr h₂.le) _ hn
  exact (inv_lt_inv₀ h₂ h₁).mpr (by linarith)

/-! ## 4. Portfolio risk (`allocation.js`: `riskContributions`, `kellyFraction`) -/

/-- **Risk contributions add up to portfolio volatility** (Euler decomposition):
    with `σ² = wᵀ C w` and `σ > 0`, `∑ᵢ wᵢ (C w)ᵢ / σ = σ`. -/
theorem risk_contributions_sum (n : ℕ) (C : ℕ → ℕ → α) (w : ℕ → α) {σ : α} (hσ : 0 < σ)
    (h2 : σ ^ 2 = ∑ i ∈ range n, ∑ j ∈ range n, w i * C i j * w j) :
    ∑ i ∈ range n, w i * (∑ j ∈ range n, C i j * w j) / σ = σ := by
  have hq : ∑ i ∈ range n, w i * (∑ j ∈ range n, C i j * w j) = σ ^ 2 := by
    rw [h2]
    refine sum_congr rfl fun i _ => ?_
    rw [mul_sum]
    refine sum_congr rfl fun j _ => ?_
    ring
  have hs : ∑ i ∈ range n, w i * (∑ j ∈ range n, C i j * w j) / σ
      = (∑ i ∈ range n, w i * (∑ j ∈ range n, C i j * w j)) * σ⁻¹ := by
    rw [sum_mul]; exact sum_congr rfl fun i _ => div_eq_mul_inv _ _
  rw [hs, hq]
  field_simp

/-- Kelly fraction for a log-normal asset: `(μ - r) / σ²`. -/
def kellyFraction (μ r σ : α) : α := (μ - r) / σ ^ 2

/-- Expected log growth rate `r + f(μ - r) - f²σ²/2` of a constant fraction `f`. -/
def growthRate (μ r σ f : α) : α := r + f * (μ - r) - f ^ 2 * σ ^ 2 / 2

/-- **The Kelly fraction maximizes expected log growth**: no other fraction does better. -/
theorem kelly_optimal (μ r σ f : α) (hσ : σ ≠ 0) :
    growthRate μ r σ f ≤ growthRate μ r σ (kellyFraction μ r σ) := by
  have key : growthRate μ r σ (kellyFraction μ r σ) - growthRate μ r σ f
      = σ ^ 2 / 2 * (f - kellyFraction μ r σ) ^ 2 := by
    unfold growthRate kellyFraction
    field_simp
    ring
  have hnn : 0 ≤ σ ^ 2 / 2 * (f - kellyFraction μ r σ) ^ 2 := by positivity
  linarith

/-! ## 5. Drawdown (`portfolio.js`: `maxDrawdown`) -/

/-- For a positive value at or below its running peak, the drawdown `v/peak - 1`
    lies in `(-1, 0]`. -/
theorem drawdown_bounds {v peak : α} (hv : 0 < v) (h : v ≤ peak) :
    -1 < v / peak - 1 ∧ v / peak - 1 ≤ 0 := by
  have hp : 0 < peak := lt_of_lt_of_le hv h
  constructor
  · have : 0 < v / peak := div_pos hv hp
    linarith
  · have : v / peak ≤ 1 := (div_le_one hp).mpr h
    linarith

end QuantScholarProofs

/-! ## Axiom audit: every theorem should depend only on Lean's standard axioms
    (`propext`, `Classical.choice`, `Quot.sound`) and on no `sorryAx`. -/
#print axioms QuantScholarProofs.crr_put_call_parity
#print axioms QuantScholarProofs.american_ge_european
#print axioms QuantScholarProofs.american_ge_intrinsic
#print axioms QuantScholarProofs.rnProb_mem_iff
#print axioms QuantScholarProofs.rnProb_martingale
#print axioms QuantScholarProofs.payoff_parity
#print axioms QuantScholarProofs.bondPV_mono
#print axioms QuantScholarProofs.par_bond
#print axioms QuantScholarProofs.bond_price_strictAnti_yield
#print axioms QuantScholarProofs.risk_contributions_sum
#print axioms QuantScholarProofs.kelly_optimal
#print axioms QuantScholarProofs.drawdown_bounds
