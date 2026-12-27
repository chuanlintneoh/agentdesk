from fastmcp import FastMCP
import sqlite3
import json
from typing import Optional
import chromadb
# import requests
from dataset import current_profile
from embedding_config import prefixes
from helper.debug import debug_print
from retrieval import Result
from retrieval.rerank import load_reranker, rerank

mcp = FastMCP("AgentDesk")

MAX_WARMUP_COLLECTIONS = 5
TOP_K = 3          # chunks returned to the model
CANDIDATES = 30    # chunks fetched when the profile has a reranker

def get_chroma_client() -> Optional[chromadb.PersistentClient]:
    try:
        chroma_client = chromadb.PersistentClient(path=current_profile["chroma_path"])
        debug_print(f"ChromaDB client initialized at '{current_profile['chroma_path']}'.")
        return chroma_client
    except Exception as e:
        debug_print(f"Failed to initialize ChromaDB client at '{current_profile['chroma_path']}': {str(e)}")
        return None
chroma_client = get_chroma_client()

if chroma_client:
    try:
        ef = current_profile["embedding_fn"]
        _ = ef(["warmup"])
        collections = chroma_client.list_collections()
        for col in collections[:MAX_WARMUP_COLLECTIONS]:
            col_name = col.name if hasattr(col, "name") else str(col)
            active_col = chroma_client.get_collection(name=col_name, embedding_function=None)
            _ = active_col.query(query_embeddings=ef(["warmup"]), n_results=1)
        debug_print("Embedding function and vector index warm-up completed successfully.")
        if current_profile.get("reranker"):
            load_reranker(current_profile["reranker"]).predict([("warmup", "warmup")])
    except Exception as e:
        debug_print(f"Failed to complete vector warm-up: {str(e)}")

# Rule of Thumb: If tool waits for something external (network, disk, database), use async def. If only uses CPU and memory, use def.
@mcp.tool
def get_database_blueprint() -> str:
    """
    Returns the blueprint of the SQL database, including all available tables and their schemas.
    Call this tool first before writing any SQL queries to understand the schema.
    """
    debug_print("[MCP Execution] Retrieve database blueprint triggered.")
    try:
        with sqlite3.connect(current_profile["sql_path"]) as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
            tables = [row[0] for row in cursor.fetchall()]
            
            if not tables:
                return "SQL Database Status: Connected, but the database currently contains 0 tables."
            
            blueprint = []
            for table in tables:
                cursor.execute(f"PRAGMA table_info({table});")
                columns = cursor.fetchall()
                table_schema = [f"Table: {table}"]
                for col in columns:
                    col_name = col[1]
                    col_type = col[2]
                    is_pk = " [PRIMARY KEY]" if col[5] == 1 else ""
                    table_schema.append(f"  - {col_name} ({col_type}){is_pk}")
                blueprint.append("\n".join(table_schema))
            return "\n\n".join(blueprint)
            
    except Exception as e:
        debug_print(f"Failed to retrieve database blueprint: {str(e)}")
        return f"Failed to retrieve database blueprint: {str(e)}"

@mcp.tool
def execute_sql_query(query: str) -> str:
    """
    Executes a read-only SQL SELECT query against the internal database.
    Use this tool to extract structured data.
    """
    debug_print(f"[MCP Execution] Execute SQL query triggered: {query}")
    try:
        # Strict security filter wrapper
        forbidden_cmds = ["drop", "delete", "update", "insert", "alter", "create"]
        if any(cmd in query.lower() for cmd in forbidden_cmds):
            return "Security Restriction: Write and structure alteration operations are strictly prohibited."

        with sqlite3.connect(current_profile["sql_path"]) as conn:
            cursor = conn.cursor()
            cursor.execute(query)
            rows = cursor.fetchall()

            column_names = [desc[0] for desc in cursor.description]
            
            if not rows:
                return "Query executed successfully. Result set is empty."
                
            structured_data = [dict(zip(column_names, row)) for row in rows]
            return json.dumps(structured_data, indent=2)

    except Exception as e:
        debug_print(f"SQL Runtime failure: {str(e)}")
        return f"SQL Runtime failure: {str(e)}"

@mcp.tool
def list_vector_collections() -> str:
    """
    Lists all available semantic vector text collections stored in the RAG database.
    Use this first to discover available text vector spaces.
    """
    debug_print("[MCP Execution] Discovery triggered: Listing all vector collections...")
    try:
        if not chroma_client:
            debug_print("ChromaDB client is not initialized.")
            return "Error: ChromaDB client is not initialized."
        
        available_collections = chroma_client.list_collections()
        
        if not available_collections:
            return "Available vector collections: None (The vector database is empty)."
            
        chosen = current_profile["collections"]   # a store may also hold experiment versions
        names = [c.name for c in available_collections if c.name in chosen]
        return f"Available vector collections: {', '.join(names)}"
        
    except Exception as e:
        debug_print(f"Failed to list vector collections: {str(e)}")
        return f"Error listing vector collections: {str(e)}"

def _has_titles(collection) -> bool:
    """Only collections built in L04 carry a clean `title` on each chunk."""
    first = collection.get(limit=1, include=["metadatas"])["metadatas"]
    return bool(first) and "title" in (first[0] or {})

@mcp.tool
def list_titles(collection_name: str, contains: str = "") -> str:
    """
    Lists the document titles in a vector collection, to get the exact title for retrieve_text_context.

    Parameters:
    - collection_name: The exact name of the collection.
    - contains: Optional word to narrow the list (case-insensitive).
    """
    debug_print(f"[MCP Execution] List titles triggered: {collection_name} '{contains}'")
    try:
        collection = chroma_client.get_collection(name=collection_name.strip())
    except Exception:
        return f"Error: The vector collection '{collection_name}' does not exist. Use list_vector_collections to see valid options."
    if not _has_titles(collection):
        return f"Collection '{collection_name}' has no titles, so it cannot be filtered by title. Search it without one."
    metadatas = collection.get(include=["metadatas"])["metadatas"]
    titles = sorted({m["title"] for m in metadatas if contains.strip().lower() in m["title"].lower()})
    if not titles:
        return f"No title contains '{contains}'. Call list_titles without `contains` to see them all."
    return "\n".join(titles)

def _store_mismatch(collection) -> Optional[str]:
    """An error message if the collection's model or distance metric is not the one this profile expects."""
    stored = (collection.metadata or {}).get("embedding_model")   # written when the chunks were built
    expected = current_profile["model_name"]                      # used for questions
    if stored != expected:
        return (f"Error: collection '{collection.name}' was built with model '{stored}', "
                f"but questions use '{expected}'.")
    space = collection.configuration_json["hnsw"]["space"]        # Chroma records the metric itself
    if space != current_profile["metric"]:
        return (f"Error: collection '{collection.name}' uses the '{space}' metric, "
                f"but this profile expects '{current_profile['metric']}'.")
    return None

@mcp.tool
def retrieve_text_context(
    collection_name: str,
    semantic_query: str,
    titles: Optional[list[str]] = None
) -> str:
    """
    Performs a semantic similarity search inside a specific vector collection.

    Parameters:
    - collection_name: The exact name of the collection to search.
    - semantic_query: The natural language question or context theme to search for.
    - titles: Optional exact titles, as returned by list_titles, to search only those documents.
    """
    debug_print(f"[MCP Execution] Retrieve text context triggered: {semantic_query}")
    try:
        if not chroma_client:
            debug_print("ChromaDB client is not initialized.")
            return "Error: ChromaDB client is not initialized."
        
        collection = chroma_client.get_collection(
            name=collection_name.strip(),
            embedding_function=None      # questions are embedded below, after the model check
        )
    except Exception as e:
        return f"Error: The vector collection '{collection_name}' does not exist. Use list_vector_collections to see valid options."

    mismatch = _store_mismatch(collection)
    if mismatch:
        debug_print(mismatch)
        return mismatch

    reranker_name = current_profile.get("reranker")
    query_kwargs = {"n_results": CANDIDATES if reranker_name else TOP_K}
    if titles:
        if not _has_titles(collection):
            return f"Collection '{collection_name}' has no titles, so it cannot be filtered by title. Search again without `titles`."
        # a title that matches nothing returns no error from Chroma, so check before searching
        unknown = [t for t in titles if not collection.get(where={"title": t}, limit=1)["ids"]]
        if unknown:
            return f"Unknown title(s): {', '.join(unknown)}. Use list_titles to get the exact titles."
        query_kwargs["where"] = {"title": {"$in": titles}}
    
    # Querying the vector space database
    query_prefix = prefixes(current_profile["model_name"])[0]
    results = collection.query(query_embeddings=ef([query_prefix + semantic_query]), **query_kwargs)
    
    found = []   # (text, metadata, distance), closest first
    if results and results.get("documents") and results["documents"][0]:
        found = [(text_block, metadata or {}, distance) for text_block, metadata, distance
                 in zip(results["documents"][0], results["metadatas"][0], results["distances"][0])]
    # The cut-off asks one thing: is anything relevant at all? Only the closest chunk is checked (lower is closer);
    # an answer can sit much farther down, where the reranker finds it.
    if found and found[0][2] > current_profile["max_distance"]:
        found = []

    if reranker_name:
        # the reranker's id is the position in `found`, to get the metadata and distance back
        candidates = [Result(str(n), text_block, "", distance) for n, (text_block, _, distance) in enumerate(found)]
        best = rerank(load_reranker(reranker_name), semantic_query, candidates, TOP_K)
        found = [found[int(r.id)] for r in best]

    extracted_text = []
    for idx, (text_block, metadata, distance) in enumerate(found):
        # Dynamic metadata extraction for cleaner context mapping
        source_file = metadata.get("source", "Unknown Asset")
        chunk_idx = metadata.get("chunk_idx", idx)
        extracted_text.append(
            f"--- Context Block {idx+1} [Source: {source_file} | Chunk ID: {chunk_idx} | Distance: {distance:.2f}] ---\n"
            f"{text_block.strip()}\n"
        )
    if extracted_text:
        return "\n".join(extracted_text)
    return f"Search execution succeeded, but no matching context chunks were found inside '{collection_name}'."

# @mcp.tool
# def fetch_external_api_data(url: str, params_json: str = "") -> str:
#     """
#     Fetches real-time market data, travel schedules, or external API endpoints.
#     Use this to pull live contextual information from external web services.
    
#     Parameters:
#     - url: The absolute HTTP target URL address.
#     - params_json: Optional JSON string representing query parameters (defaults to empty string "").
#     """
#     debug_print(f"[MCP Execution] External API Fetch triggered: {url}")
#     try:
#         # Prevent accessing internal cluster infrastructure loops (SSRF protection)
#         if "localhost" in url or "127.0.0.1" in url or "backend" in url:
#             return "Security Restriction: Access to internal network routes is blocked."
            
#         params = json.loads(params_json) if params_json else None
#         response = requests.get(url, params=params, timeout=5)
        
#         if response.status_code != 200:
#             return f"External service responded with HTTP status code: {response.status_code}"
            
#         return response.text
#     except Exception as e:
#         debug_print(f"Network fetch error: {str(e)}")
#         return f"Network fetch error: {str(e)}"

TOOLS_LIST = [
    get_database_blueprint,
    execute_sql_query,
    list_vector_collections,
    list_titles,
    retrieve_text_context,
    # fetch_external_api_data
]