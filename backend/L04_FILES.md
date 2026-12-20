# L04 files: what exists, why, and when

A "store" is a folder holding a vector database. A "collection" is one way of cutting the same documents into
chunks (pieces). There are still the same three stores as before L04.

## Stores in use (`data/`)
| Folder | What it holds |
|---|---|
| `movies_chroma` | All movie scripts (605,006 chunks). Not touched by L04. |
| `agentdesk_chroma` | The first 50 movie scripts, cut 6 ways (below) |
| `corporateAAPL_chroma` | Apple annual report (10-K), cut 4 ways (below) |

A "token" is a word piece. The embedding model reads at most 256 per chunk and ignores the rest.

| Collection name ends with | In plain words | Movies | Apple |
|---|---|---|---|
| `tokens` | Cut every 220 tokens | yes | yes |
| `fixed_cap` | Cut every 1,000 characters, or sooner at 220 tokens | yes | yes |
| `recursive_cap` | Cut at a paragraph, line, sentence or word end; at most 220 tokens | yes | yes |
| `scenes_cap` | Cut at screenplay scene headings (INT./EXT.); at most 220 tokens | yes | |
| `scenes_carry_cap` | Same, and each chunk repeats the end of the one before | yes | |
| `fixed_title_cap` | Like `fixed_cap`, with the film title written at the top of each chunk | yes | |
| `sections_cap` | Cut at the report's "Item" headings; at most 220 tokens | | yes |

## Archive (`data/archive/`, safe to ignore, nothing reads it by default)
| Folder | What and why | Made |
|---|---|---|
| `L03_baseline/` | The two small stores as they were before L04. Kept as the "before" comparison. | before L04 |
| `L04_1_uncapped_truncated_2026-12-19/` | First L04 build. **Wrong:** all but `tokens` had chunks longer than 256 tokens, so text was never searched. Includes its download zip. | 2026-12-19 |
| `L04_2_colab_download_capped_2026-12-19/` | The corrected Colab download and its zip. Already copied into the stores in use, so it is a spare copy. | 2026-12-19 evening |

## Scores (`eval/`)
- `results.csv`: valid runs only. Names starting `x-` compare with every stored vector (exact search); names starting
  `l04-` or `baseline` use the fast approximate index.
- `results_archive_L04_truncated.csv`: the 68 rows measured on the wrong chunks. Do not quote them.

## Timeline
| When | What happened |
|---|---|
| 2026-12-06 | L03 baseline scored. L04 topics taught; cleaning and chunking code written. |
| 2026-12-19 | First Colab build: 10 collections. Old stores moved to `L03_baseline/`. Scored; movies `tokens` chosen. |
| 2026-12-19 | Found that only `tokens` respected the 256-token limit (Claude's mistake). Handoff written. |
| 2026-12-19 | Claude started rebuilding on the laptop against your wish; stopped, its two Apple collections removed. |
| 2026-12-19 | Second Colab build (8 capped collections), verified and scored. |
| 2026-12-19 | Files reorganised as above. |

## Commands (run from `backend/`)
    python eval/run_retrieval_eval.py x-fixed_cap fixed_cap --exact    # score one collection (appends to results.csv)
    python eval/neighbour_eval.py                                      # neighbour test
