import { GoogleGenAI } from "@google/genai";

// REVERT: The API key is now passed as a parameter again to support usage in a public,
// static environment where environment variables are not available.
export const generateSummary = async (prompt: string, apiKey: string): Promise<string> => {
    if (!apiKey) {
        throw new Error("A chave da API Gemini não foi fornecida.");
    }
    const ai = new GoogleGenAI({ apiKey: apiKey });

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
        });
        return response.text;
    } catch (error) {
        console.error("Error generating summary with Gemini:", error);
        if (error instanceof Error) {
            throw new Error(`Erro da API Gemini: ${error.message}`);
        }
        throw new Error("Ocorreu um erro desconhecido ao contatar a API Gemini.");
    }
};