AcadAI – Technical Explanation
1. Project Overview
AcadAI is an AI-powered academic regulations assistant built using Retrieval-Augmented Generation (RAG). It helps students ask questions about university academic regulations and receive simple, accurate answers with references to the original PDF document.
The system uses the official 28-page KLH Y25 B.Tech Artificial Intelligence and Data Science regulations document as its knowledge source.
2. Chunking Strategy
The PDF is processed using PyMuPDF, which extracts text page by page.
The extracted text is divided into smaller chunks of approximately 180 words.
A 35-word overlap is maintained between consecutive chunks to preserve context.
Page numbers and section information are retained for accurate source citations.
The processed document produces 155 text chunks organized into 52 sections.
Why chunking?
Instead of searching through the entire PDF for every question, smaller chunks allow the system to identify relevant information more efficiently while preserving important context.
3. Retrieval Strategy
AcadAI uses Sentence Transformers and FAISS to retrieve relevant information.
Sentence Transformers converts each text chunk into a numerical vector (embedding).
The all-MiniLM-L6-v2 model is used to generate embeddings.
The embeddings are normalized and stored in a FAISS vector index.
When a student asks a question, the question is converted into an embedding.
FAISS performs similarity search to identify the most relevant chunks.
The top 5 relevant passages are selected, subject to a similarity threshold of 0.30.
Why FAISS?
FAISS enables fast similarity-based searching across document embeddings, helping retrieve relevant academic rules without scanning the entire PDF.
4. Prompt Design
The retrieved passages are provided to Google Gemini as context for generating answers.
The prompt is designed with the following instructions:
Answer questions using only the retrieved document content.
Use simple, student-friendly language.
Do not invent academic rules or unsupported information.
Include the original PDF page references wherever possible.
If the required information is not available in the retrieved content, clearly state that the document does not provide the answer.
Do not answer unrelated questions using assumptions.
Why this approach?
It reduces hallucinations and ensures that answers are grounded in the official university regulations rather than the AI model's general knowledge.
5. Technology Stack
Component
Technology
Frontend
React + Vite
Backend
Python + FastAPI
PDF Extraction
PyMuPDF
Embedding Model
Sentence Transformers
Vector Search
FAISS
Generative AI
Google Gemini
Programming Languages
Python, JavaScript
6. Conclusion
AcadAI combines document processing, semantic search and generative AI to create a reliable academic question-answering system. By retrieving relevant information from official university regulations and generating answers with page citations, it makes academic information easier for students to access and understand.