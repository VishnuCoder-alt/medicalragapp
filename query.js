import * as dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { Pinecone } from '@pinecone-database/pinecone';
import { GoogleGenAI } from '@google/genai';

// Load environment variables from .env file
dotenv.config();

const app = express();
const __dirname = path.resolve();

// Initialize the Gemini API client
const ai = new GoogleGenAI({});
const History = [];

// Middleware to parse JSON bodies from incoming requests
app.use(express.json());

// Serve static files from the 'public' directory
// This is how the front-end (HTML, CSS, JS) is served
app.use(express.static(path.join(__dirname, 'public')));

// Function to transform the user's query for embedding
async function transformQuery(question) {
    History.push({
        role: 'user',
        parts: [{ text: question }]
    });

    const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: History,
        config: {
            systemInstruction: `You are a query rewriting expert. Based on the provided chat history, rephrase the "Follow Up user Question" into a complete, standalone question that can be understood without the chat history. Only output the rewritten question and nothing else.`,
        },
    });

    // Remove the user's question from history after transformation
    History.pop();
    
    // The response object structure can vary, handle potential missing properties
    const rewrittenQuery = response?.candidates?.[0]?.content?.parts?.[0]?.text;
    return rewrittenQuery || question; // Return original question as a fallback
}

// Function to handle the entire RAG pipeline and chat response
async function chatting(question) {
    // Convert the question into a vector-searchable query
    const queries = await transformQuery(question);

    const embeddings = new GoogleGenerativeAIEmbeddings({
        apiKey: process.env.GEMINI_API_KEY,
        model: 'text-embedding-004',
    });

    // Get the vector for the rewritten query
    const queryVector = await embeddings.embedQuery(queries);

    // Connect to Pinecone and search for relevant documents
    const pinecone = new Pinecone();
    const pineconeIndex = pinecone.Index(process.env.PINECONE_INDEX_NAME);

    const searchResults = await pineconeIndex.query({
        topK: 10,
        vector: queryVector,
        includeMetadata: true,
    });

    // Consolidate the search results into a single context string
    const context = searchResults.matches
        .map(match => match.metadata.text)
        .join("\n\n---\n\n");

    // Correctly structure the prompt for RAG
    const fullPrompt = `You have to behave like an Oncology Expert.
You will be given a context of relevant medical information and a user question.
Your task is to answer the user's question based ONLY on the provided context.
If the answer is not in the context, you must say "I could not find the answer in the provided document."
Keep your answers clear, concise, and medically accurate, ensuring explanations are understandable for the intended audience.
      
Context: ${context}
User Question: ${queries}
    `;

    // Push the full prompt with context to the chat history
    History.push({
        role: 'user',
        parts: [{ text: fullPrompt }]
    });

    // Generate the response from the Gemini model
    const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: History,
    });
    
    const modelResponseText = response?.candidates?.[0]?.content?.parts?.[0]?.text;

    // Push the model's response to the history for conversation continuity
    if (modelResponseText) {
        History.push({
            role: 'model',
            parts: [{ text: modelResponseText }]
        });
    }

    return modelResponseText;
}

// The main chat API endpoint that the front-end will call
app.post('/chat', async (req, res) => {
    try {
        const userProblem = req.body.question;
        const answer = await chatting(userProblem);
        res.json({ answer: answer || 'I could not find the answer in the provided document.' });
    } catch (error) {
        console.error('Error in chat route:', error);
        res.status(500).json({ error: 'An error occurred during processing.' });
    }
});

// IMPORTANT CHANGE: Do not start the server with app.listen().
// Instead, export the Express app to allow Vercel to handle it.
// This is the key to making it serverless-compatible.
export default app;
