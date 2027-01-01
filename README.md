# AgentDesk

An AI agent that answers questions from a SQL database and a library of documents, and shows where it looked. The page draws each run as a route: every stop is one tool call, and opening it shows the exact query and what came back.

[![Preview of the video: a question is sent, the route is drawn, the quoted line arrives on a yellow sign, and the stop that found it is opened](docs/demo.gif)](docs/demo.mp4)

**[Watch the video](docs/demo.mp4)** (48 seconds, with sound). It shows the Next.js page.

The video and the pictures show runs on sample data (films, and Apple’s filings), recorded with the real agent (`demo/replies/`). The recordings hold no times, so the pace is an estimate.

## How it works

A LangGraph loop calls `openai/gpt-oss-120b` on Groq. The model asks for one or more tools, reads what comes back and decides again. There are five tools: read the database schema, run a SQL query, list the vector collections, list the titles, and search the documents. The agent calls them directly, and the backend offers the same five to other clients over MCP.

A tool result of more than 1,200 tokens is summarized by a smaller model (`openai/gpt-oss-20b`) before the large one reads it. At its 8th request the agent is stopped and has to answer from what it has. The page says so on the sign.

Built with FastAPI, LangChain, LangGraph, MCP, SQLite and Chroma; Next.js, React and TypeScript; Streamlit; Docker.

## The search, measured

Each step was scored on the same 43 questions about the sample film data. The count is how often the right passage was among the first three (hit@3). The last column has only the 22 questions that were held out while the steps were chosen:

| Step | All 43 | Held-out 22 |
|---|---|---|
| Passages of a fixed size (`baseline`) | 23 | 13 |
| The film title in every passage (`x-fixed_title_cap`) | 26 | 13 |
| A new embedding model (`arctic-s-fixed_title_cap`) | 31 | 16 |
| A reranker that sorts 30 candidates (`L06-dense-mxbai`) | **39** | **21** |

The last three rows compare the question with every stored vector. The app uses an approximate index (HNSW), which can miss some: the third step scores 28 of 43 on it (`L06-dense-index`), and the reranker was not scored on it. The numbers are in `backend/eval/results.csv` and `results_rerank.csv`. They measure the search, not whether the agent's final answers are right.

## What went wrong, and what changed

**Rate limits.** Every schema the agent read stayed in the chat history and made the next step cost more, until long runs hit the model's limit. Long results were first cut before they were kept, but a single one could still be too much. Now the smaller model summarizes the first 16,000 characters. If that fails, the result is cut to 4,000.

**Guessed column names.** Queries failed because the model made up columns. The system prompt now tells it to read the schema before it writes a query, and the tool that lists the tables also gives every column and its type.

**Choices nobody could follow.** The model now has to write down its reasoning before each tool call. The page shows it with the stop, and reading it helped to improve the system prompt.

## What the page shows

The answer says which stop it came from. The page finds that out itself, by looking for the quoted words in what the tools returned:

![The Next.js page: the question, a route with three stops, and the answer on a yellow sign](docs/nextjs-answer.png)

Opening that stop shows the search and the passage, with the quoted line marked:

![An opened stop: the search on the left, the passage with the quoted line on the right](docs/nextjs-stop.png)

A search that finds nothing is an open circle, and one that was never sent is a dotted line:

![A longer run in dark mode: eight stops, one of them empty and one not sent, and the answer on a yellow sign](docs/nextjs-dark.png)

## Known limits

- **SQL is not safely read-only.** A filter refuses queries that contain words such as "delete" or "create", but the connection can write, and `REPLACE … RETURNING` gets past the filter. It also refuses a harmless search for "created". Opening the database read-only would make the filter unnecessary.
- **The search can miss what is there.** In the Apple run above it found nothing in the annual report, although the report states the same gross margins as the agent's table. A search returns nothing at all when its closest passage is farther away than a fixed distance (`max_distance` in `backend/dataset.py`), and this query was a list of keywords.
- **Some figures are the model's own arithmetic.** In the Apple report that is 24 of 52. The page counts them but does not check them. Worked out again from the rows, 23 are right, and the operating profit after tax for 2022 should be $100.1 B, not $100.0 B.
- **Summaries do not always save anything.** In the one recorded run that needed one, 5,785 characters became 5,806.
- **No recorded run calls two tools at once.** The page can draw it, but only the tests show that.

## Run the app

The app needs a [Groq](https://console.groq.com) key, the packages of the backend and two sets of data.

1. Set up once:
   1. In the project root, copy `.env.example` to `.env` and fill in both values. The email address is sent to the SEC, which asks for one when a report is downloaded.
      ```bash
      cp .env.example .env
      ```
   2. Install the packages, in `backend/` and in a virtual environment. The last two are only for the setup:
      ```bash
      pip install -r requirements.txt yfinance sec-edgar-downloader
      ```
   3. Download the [movie scripts corpus](https://www.kaggle.com/datasets/gufukuro/movie-scripts-corpus) from Kaggle and unpack it to `backend/.tmp/movies/movie-scripts-corpus`.
   4. Build the databases, also in `backend/`. The first command sets up Apple's accounts, its annual report and the film tables, the second the screenplays of 50 films:
      ```bash
      python scripts/db_setup.py
      python -c "from scripts.db_vector import setup_movie_vectordb; setup_movie_vectordb()"
      ```
2. Start the app, with one of these:
   - Option A: Docker Compose. Start Docker (Docker Desktop on Windows), then run one of these in the project root:
     - Backend only
       ```bash
       docker compose up --build
       ```
     - Backend and Next.js page
       ```bash
       docker compose --profile nextjs up --build
       ```
     - Backend and Streamlit dashboard
       ```bash
       docker compose --profile streamlit up --build
       ```
     - Backend, Next.js page and Streamlit dashboard
       ```bash
       docker compose --profile all up --build
       ```

     Add `-d` to run it in the background. The first start of a new backend container can take several minutes, for example when Hugging Face limits the model checks (error 429). If Compose gives up with "backend is unhealthy", wait until the backend is healthy (see step 4) and run the command again.
   - Option B: without Docker, each service in its own terminal:
     1. Start the backend (in `backend/`):
        ```bash
        uvicorn main:app --port 8000 --reload
        ```
     2. Start a page, or both:
        - Next.js page (in `frontend/`)
          ```bash
          npm ci
          npm run dev
          ```
        - Streamlit dashboard (in `dashboard/`, in its own virtual environment)
          ```bash
          pip install -r requirements.txt
          streamlit run app.py
          ```
3. Open it:
   - Next.js page: <http://localhost:3000>
   - Streamlit dashboard: <http://localhost:8501>
   - API documentation: <http://localhost:8000/docs>
4. With Docker, check and stop it from the project root:
   - What is running
     ```bash
     docker compose --profile all ps
     ```
   - Follow the backend's log (Ctrl+C stops following)
     ```bash
     docker compose logs -f backend
     ```
   - Stop, keeping the containers
     ```bash
     docker compose --profile all stop
     ```
   - Stop and remove the containers (`backend/data` stays)
     ```bash
     docker compose --profile all down
     ```

   Containers that you did not stop come back when Docker starts again.

The backend loads one set of data at a time, the sample film data by default. For the question about Apple, set the environment variable `ACTIVE_DATASET=corporateAAPL` before starting it without Docker. `docker-compose.yaml` does not pass this variable to the backend, so with Docker it loads the film data.

## Where to look

- `frontend/lib/`: how the event stream becomes a route and a sign, with tests that replay the recorded runs
- `frontend/lib/evidence.ts`: how the quote, the rows and the figures of an answer are held against what came back
- `frontend/components/route-map.tsx`: how the route is drawn
- `backend/eval/`: retrieval scored on questions with known answers (hit@k, recall, nDCG, MRR), with keyword, hybrid and reranked search compared

## The second dashboard

A smaller page on the same backend, in Streamlit. It shows the steps as the agent takes them, each with its query or search and what came back, and then the answer.

## Run the tests

```bash
cd frontend && npm test
cd backend && pytest
cd dashboard && pytest
```

The two Python parts each have a virtual environment of their own.
