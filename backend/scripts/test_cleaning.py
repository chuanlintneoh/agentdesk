from scripts.cleaning import clean_html, title_from_source


def test_entities_are_decoded_not_stripped():
    assert clean_html("<p>payment&#59;5(3)to any Tax</p>") == "payment;5(3)to any Tax"


def test_non_breaking_space_becomes_space():
    assert clean_html("Item 1A.&#160;&#160;Risk Factors") == "Item 1A. Risk Factors"


def test_block_tags_keep_headings_on_their_own_line():
    raw = "<div>Apple Inc. | 2025 Form 10-K | 4</div><div>Item 1A.&#160;Risk Factors</div><p>The following</p>"
    lines = clean_html(raw).split("\n")
    assert "Item 1A. Risk Factors" in lines


def test_other_tags_removed_without_newline():
    assert clean_html("a <b>bold</b> word") == "a bold word"


def test_title_drops_the_id_and_extension():
    assert title_from_source("10 Cloverfield Lane_1179933.txt") == "10 Cloverfield Lane"
    assert title_from_source("1408_0450385.txt") == "1408"


def test_title_override_for_checked_names():
    assert title_from_source("3 10 to Yuma_0381849.txt") == "3:10 to Yuma"
    assert title_from_source("1976 l lection du Parti qu b cois_11327984.txt") == "1976 élection du Parti québécois"
