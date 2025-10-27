import { GoogleGenAI } from "@google/genai";

export const generateSummary = async (prompt: string, apiKey: string): Promise<string> => {
    if (!apiKey) {
        throw new Error("A chave de API do Gemini não foi fornecida. O resumo não pode ser gerado.");
    }

    const ai = new GoogleGenAI({ apiKey });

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
