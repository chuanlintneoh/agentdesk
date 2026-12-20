import pytest

from scripts.chunking import STRATEGIES, chunk_fixed, chunk_recursive, chunk_scenes, chunk_tokens, chunk_sections, _tokenizer


def test_windows_and_positions():
    text = "x" * 2500
    chunks = chunk_fixed(text, size=1000, overlap=200)
    assert [(c.start, c.end) for c in chunks] == [(0, 1000), (800, 1800), (1600, 2500)]
    assert all(c.text == text[c.start:c.end] for c in chunks)
    assert [c.index for c in chunks] == [0, 1, 2]


def test_no_final_fragment_inside_previous_chunk():
    # length 9700: the chunk at 8800 already ends at 9800, so no chunk starts at 9600
    chunks = chunk_fixed("x" * 9700, size=1000, overlap=200)
    assert chunks[-1].start == 8800 and chunks[-1].end == 9700


def test_every_character_is_covered():
    text = "".join(str(i % 10) for i in range(5321))
    chunks = chunk_fixed(text, size=1000, overlap=200)
    assert chunks[0].start == 0 and chunks[-1].end == len(text)
    assert all(a.end > b.start for a, b in zip(chunks, chunks[1:]))   # neighbours overlap


def test_short_text_is_one_chunk_and_empty_text_none():
    assert len(chunk_fixed("short")) == 1
    assert chunk_fixed("") == []


def test_recursive_prefers_paragraph_breaks_and_keeps_offsets():
    para = ("word " * 40).strip() + "\n\n"          # 200 characters + break
    text = para * 12
    chunks = chunk_recursive(text, size=1000, overlap=100)
    assert all(c.text == text[c.start:c.end] for c in chunks)
    assert all(len(c.text) <= 1000 for c in chunks)
    assert all(c.text.endswith("\n\n") for c in chunks[:-1])


def test_recursive_text_without_separators_cuts_at_size():
    chunks = chunk_recursive("x" * 2500, size=1000, overlap=100)
    assert chunks[0].end == 1000 and chunks[-1].end == 2500


def test_recursive_covers_text_and_always_moves_forward():
    text = "A line of dialogue. " * 400
    chunks = chunk_recursive(text, size=500, overlap=100)
    assert chunks[0].start == 0 and chunks[-1].end == len(text)
    assert all(b.start > a.start and b.start <= a.end for a, b in zip(chunks, chunks[1:]))
    assert all(not c.text[0].isspace() for c in chunks[1:])


def _script(n_scenes, scene_len):
    scenes = [f"INT. ROOM {i} - DAY\n" + ("Dialogue line here.\n" * (scene_len // 20)) for i in range(n_scenes)]
    return "".join(scenes), scenes


def test_scenes_pack_short_scenes_and_start_at_headings():
    text, _ = _script(10, 300)                        # each scene about 320 characters
    chunks = chunk_scenes(text, size=1000, overlap=100)
    assert all(c.text == text[c.start:c.end] for c in chunks)
    assert all(c.text.startswith("INT. ROOM") for c in chunks)
    assert all(len(c.text) <= 1000 for c in chunks)
    assert chunks[0].heading == "INT. ROOM 0 - DAY"
    assert chunks[0].start == 0 and chunks[-1].end == len(text)
    assert all(a.end == b.start for a, b in zip(chunks, chunks[1:]))   # no gaps, no overlap


def test_scenes_split_a_long_scene_and_keep_its_heading():
    text, _ = _script(6, 300)
    long_scene = "INT. BIG HALL - NIGHT\n" + ("A long speech goes on and on.\n" * 100)
    text = text + long_scene
    chunks = chunk_scenes(text, size=1000, overlap=100)
    big = [c for c in chunks if c.heading == "INT. BIG HALL - NIGHT"]
    assert len(big) >= 3 and all(len(c.text) <= 1000 for c in big)
    assert chunks[-1].end == len(text)


def test_scenes_fall_back_to_recursive_without_headings():
    text = "Just some prose. " * 300
    assert [c.end for c in chunk_scenes(text)] == [c.end for c in chunk_recursive(text)]


def test_scene_carry_repeats_the_end_of_the_previous_chunk():
    text, _ = _script(10, 300)
    chunks = chunk_scenes(text, size=1000, overlap=100, carry=200)
    assert all(c.text == text[c.start:c.end] for c in chunks)
    assert all(len(c.text) <= 1000 for c in chunks)
    assert all(b.start < a.end for a, b in zip(chunks, chunks[1:]))    # neighbours now share text
    assert chunks[0].start == 0 and chunks[-1].end == len(text)


def test_tokens_respect_the_size_and_keep_offsets():
    text = "The gardener waters the blue fern and hums an old tune all morning. " * 200
    chunks = chunk_tokens(text, size=100, overlap=20)
    tok = _tokenizer()
    assert all(c.text == text[c.start:c.end] for c in chunks)
    assert all(len(tok.encode(c.text, add_special_tokens=False).ids) <= 100 for c in chunks)
    assert len(chunks) > 5
    assert all(a.end > b.start for a, b in zip(chunks, chunks[1:]))   # neighbours overlap


def test_tokens_do_not_cut_inside_a_split_word():
    text = "antidisestablishmentarianism and floccinaucinihilipilification " * 60
    chunks = chunk_tokens(text, size=30, overlap=6)
    for c in chunks:
        assert c.start == 0 or text[c.start - 1] == " "              # starts at a word start
        assert c.end == len(text) or text[c.end] == " " or text[c.end - 1] == " "   # ends at a word end


def test_sections_ignore_the_contents_page_and_keep_the_item_heading():
    contents = "".join(f"Item {n}.\nTitle {n}\n" for n in ("1", "1A", "1B", "2", "3", "4"))
    body = "".join(f"Item {n}. Title {n}\n" + ("Some text of the section. " * 60) + "\n" for n in ("1", "1A", "1B", "2", "3", "4"))
    text = "Cover page\n" + contents + body
    chunks = chunk_sections(text, size=1000, overlap=100)
    assert all(c.text == text[c.start:c.end] for c in chunks)
    assert all(len(c.text) <= 1000 for c in chunks)
    heads = {c.heading for c in chunks if c.heading}
    assert heads == {f"Item {n}. Title {n}" for n in ("1", "1A", "1B", "2", "3", "4")}
    assert not any(c.heading == "Item 1." for c in chunks)


@pytest.mark.parametrize("name", ["fixed", "recursive", "scenes", "scenes_carry", "sections"])
def test_token_cap_holds_for_dense_text(name):
    heading = "Item {n}. Title\n" if name == "sections" else "INT. ROOM {n} - DAY\n"
    text = "".join(heading.format(n=n) + "$1,234.56; (7.8%) | 9/10\n" * (3 + 20 * (n % 2)) for n in range(12))
    chunks = STRATEGIES[name](text, max_tokens=100)
    tok = _tokenizer()
    assert all(c.text == text[c.start:c.end] for c in chunks)
    assert max(len(tok.encode(c.text, add_special_tokens=False).ids) for c in chunks) <= 102   # a cut inside a word can add pieces
    assert chunks[0].start == 0 and chunks[-1].end == len(text)
    assert all(b.start > a.start and b.start <= a.end for a, b in zip(chunks, chunks[1:]))   # forward, no gaps


@pytest.mark.parametrize("name", ["fixed", "recursive", "scenes", "scenes_carry", "sections"])
def test_token_cap_changes_nothing_when_text_is_light(name):
    text = "".join(f"INT. ROOM {n} - DAY\n" + "Dialogue line here.\n" * 30 for n in range(8))
    assert STRATEGIES[name](text, max_tokens=1000) == STRATEGIES[name](text)
