import { GoogleGenAI, Type } from "@google/genai";
import { Person } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

/**
 * Analyzes an image to extract descriptive facial features for later matching.
 * This helps indexing when we don't have raw embeddings.
 */
export async function analyzeFacialFeatures(imageUrl: string): Promise<string> {
  try {
    // Note: In a real app we'd fetch the image and send base64. 
    // Here we'll ask Gemini to describe the person based on the URL or visual data if provided.
    // For this demo, let's assume we pass the base64 or prompt with the URL.
    
    // We'll use a prompt that asks for structural features: 
    // face shape, eye color, nose shape, identifying marks, hair style, etc.
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          text: `Analyze the person in this image. Extract detailed visual features including face shape, eye positions, nose structure, jawline, and any distinguishing marks (scars, moles). Format the output as a detailed technical description for matching records. Image URL: ${imageUrl}`
        }
      ]
    });

    return response.text || "No features extracted.";
  } catch (error) {
    console.error("AI Analysis error:", error);
    return "Analysis failed.";
  }
}

/**
 * Compares two images (or their descriptions) to calculate a confidence score.
 */
export async function compareIndividuals(personA: Person, personB: Person): Promise<{ score: number; analysis: string }> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          text: `Compare these two individuals and determine the likelihood they are the same person.
          
          Person 1 (Missing):
          Name/Description: ${personA.name || "Unknown"}
          Physical Details: ${personA.description}
          AI Extracted Features: ${personA.facialFeatures}
          Image URL: ${personA.imageUrl}
          
          Person 2 (Found):
          Description: ${personB.description}
          AI Extracted Features: ${personB.facialFeatures}
          Image URL: ${personB.imageUrl}
          
          Analyze facial similarities, age progression (if applicable), and structural features.
          Return a confidence score between 0 and 1, and a short justification.`
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.NUMBER },
            analysis: { type: Type.STRING }
          },
          required: ["score", "analysis"]
        }
      }
    });

    const result = JSON.parse(response.text || '{"score": 0, "analysis": "Comparison failed"}');
    return result;
  } catch (error) {
    console.error("AI Comparison error:", error);
    return { score: 0, analysis: "Comparison was not possible." };
  }
}

/**
 * Extracts structured person data from HTML/Text of a web page.
 */
export async function extractPersonDataFromHtml(html: string): Promise<any> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          text: `Extract missing person information from the following HTML/text of a news article or social post.
          Return a JSON object with person details.
          
          Content:
          ${html.slice(0, 50000)}`
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            age: { type: Type.NUMBER },
            gender: { type: Type.STRING, enum: ["male", "female", "other", "unknown"] },
            lastSeenLocation: { type: Type.STRING },
            description: { type: Type.STRING },
            imageUrl: { type: Type.STRING },
            sourceType: { type: Type.STRING, enum: ["media", "social"] }
          }
        }
      }
    });

    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("AI Extraction error:", error);
    throw new Error("Failed to parse page content with AI.");
  }
}
