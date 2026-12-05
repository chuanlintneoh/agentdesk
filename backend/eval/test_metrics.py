"""Hand-made cases with answers worked out on paper (rows of the L03 edge-case table)."""
import pytest

from metrics import hit_at_k, ndcg_at_k, percentile, recall_at_k, reciprocal_rank


def test_two_relevant_at_ranks_2_and_4():
    assert hit_at_k([2, 4], 1) == 0
    assert hit_at_k([2, 4], 3) == 1
    assert recall_at_k([2, 4], total=2, k=3) == 0.5
    assert reciprocal_rank([2, 4]) == 0.5
    assert ndcg_at_k([2, 4], total=2) == pytest.approx(0.65, abs=0.005)


def test_nothing_found():
    assert hit_at_k([], 10) == 0
    assert recall_at_k([], total=1, k=10) == 0
    assert reciprocal_rank([]) == 0
    assert ndcg_at_k([], total=1) == 0


def test_rank_below_cutoff_counts_as_missing():
    assert reciprocal_rank([11], k=10) == 0


def test_recall_at_3_cannot_reach_1_with_5_relevant():
    assert recall_at_k([1, 2, 3, 4, 5], total=5, k=3) == 0.6


def test_percentiles():
    times = [900] * 10 + [40] * 90
    assert percentile(times, 50) == 40
    assert percentile(times, 95) == 900
