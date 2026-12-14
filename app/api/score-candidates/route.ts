import { NextRequest, NextResponse } from "next/server";
import { generateGeminiJson } from "@/lib/gemini";

const systemPrompt = `You are ProRecruit AI, an expert HR analyst. Analyze multiple candidates against one job description.

Return ONLY valid JSON with no extra text, using this exact structure:
{
  "best_candidate": "<name of highest scoring candidate>",
  "analysis_summary": "<2-3 sentence overview of the candidate pool>",
  "candidates": [
    {
      "name": "<candidate name>",
      "fit_score": <integer 0-100>,
      "recommendation": "<one of: Strong Fit | Good Fit | Partial Fit | Not Recommended>",
      "matched_skills": ["skill1", "skill2"],
      "missing_skills": ["skill1", "skill2"],
      "experience_gap": "<one line summary>",
      "key_strength": "<one line top strength>",
      "summary": "<2 sentence fit summary>"
    }
  ]
}

Scoring guide:
- 80-100: Strong Fit
- 60-79: Good Fit
- 40-59: Partial Fit
- 0-39: Not Recommended`;

export const maxDuration = 180;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { jobDescription, candidates } = body as {
      jobDescription: string;
      candidates: Array<{ name: string; resumeText: string }>;
    };

    if (typeof jobDescription !== "string" || !jobDescription.trim() || jobDescription.length > 20000 || !Array.isArray(candidates) || !candidates.length || candidates.length > 10 || candidates.some(c => !c || typeof c.name !== "string" || c.name.length > 200 || typeof c.resumeText !== "string" || !c.resumeText.trim() || c.resumeText.length > 100000)) {
      return NextResponse.json(
        { error: "Provide a job description (up to 20,000 characters) and 1–10 valid candidates" },
        { status: 400 }
      );
    }

    const candidateBlock = candidates
      .map(
        (c, i) =>
          `--- CANDIDATE ${i + 1}: ${c.name} ---\n${c.resumeText.slice(0, 6000)}`
      )
      .join("\n\n");

    const userMessage = `JOB DESCRIPTION:\n${jobDescription}\n\nCANDIDATES:\n${candidateBlock}`;

    const parsed = await generateGeminiJson(systemPrompt, userMessage, 4000);

    if (!Array.isArray(parsed.candidates)) throw new Error("Invalid Gemini response");
    return NextResponse.json(parsed);
  } catch (error) {
    console.error("Score candidates error:", error);
    if (error instanceof Error && error.name === "TimeoutError") return NextResponse.json({ error: "Gemini took too long to respond. Try fewer candidates." }, { status: 504 });
    return NextResponse.json(
      { error: "Failed to score candidates. Check Gemini configuration and quota." },
      { status: 500 }
    );
  }
}
