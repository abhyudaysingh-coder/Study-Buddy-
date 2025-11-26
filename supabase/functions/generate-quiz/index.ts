import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Intelligent question count calculator
function calculateOptimalQuestionCount(content: string): number {
  const wordCount = content.trim().split(/\s+/).length;
  const paragraphCount = content.split(/\n\s*\n/).filter(p => p.trim().length > 0).length;
  const conceptIndicators = (content.match(/\b(define|concept|principle|theory|method|process|formula|law|rule|technique)\b/gi) || []).length;
  const listItems = (content.match(/[\n\r]\s*[-•*]\s/g) || []).length;
  const numericalData = (content.match(/\d+/g) || []).length;

  // Base question count based on content length
  let questionCount = Math.max(3, Math.floor(wordCount / 100)); // 1 question per ~100 words

  // Adjust based on content density and structure
  if (conceptIndicators > 5) questionCount += Math.floor(conceptIndicators / 3);
  if (listItems > 3) questionCount += Math.floor(listItems / 2);
  if (paragraphCount > 3) questionCount += Math.floor(paragraphCount / 2);
  if (numericalData > 10) questionCount += 2;

  // Content complexity multipliers
  if (wordCount > 500) questionCount *= 1.2;
  if (wordCount > 1000) questionCount *= 1.3;
  if (wordCount > 2000) questionCount *= 1.4;

  // Smart bounds: minimum 3, maximum 25, with sweet spots
  return Math.min(25, Math.max(3, Math.round(questionCount)));
}

// Generate content analysis for better question targeting
function analyzeContent(content: string) {
  const sections = content.split(/\n\s*\n/).filter(p => p.trim().length > 0);
  const keyTerms = content.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || [];
  const definitions = content.match(/[^.!?]*\b(?:is|are|means|refers to|defined as)\b[^.!?]*/gi) || [];
  
  return {
    sections: sections.length,
    keyTerms: [...new Set(keyTerms)].slice(0, 10), // Top 10 unique terms
    hasDefinitions: definitions.length > 0,
    hasNumerical: /\d+/.test(content),
    hasLists: /[\n\r]\s*[-•*]\s/.test(content),
    complexity: content.length > 1000 ? 'high' : content.length > 500 ? 'medium' : 'basic'
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { noteId, content, title } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');

    // Calculate optimal question count
    const questionCount = calculateOptimalQuestionCount(content);
    const analysis = analyzeContent(content);

    console.log(`Generating ${questionCount} questions for content with ${content.length} characters`);

    // Enhanced AI prompt for better question generation
    const enhancedPrompt = `
Generate exactly ${questionCount} high-quality multiple-choice questions from this educational content.

CONTENT ANALYSIS:
- Length: ${content.length} characters
- Complexity: ${analysis.complexity}
- Key terms: ${analysis.keyTerms.join(', ')}
- Has definitions: ${analysis.hasDefinitions}
- Has numerical data: ${analysis.hasNumerical}

REQUIREMENTS:
1. Create ${questionCount} questions that test different aspects:
   - ${Math.ceil(questionCount * 0.4)} factual/recall questions
   - ${Math.ceil(questionCount * 0.4)} conceptual/understanding questions  
   - ${Math.floor(questionCount * 0.2)} analytical/application questions

2. Each question must:
   - Be clear and unambiguous
   - Have 4 distinct options
   - Test important concepts from the content
   - Include a brief explanation
   - Vary in difficulty (mix of easy/medium/hard)

3. Question types to include:
   ${analysis.hasDefinitions ? '- Definition-based questions' : ''}
   ${analysis.hasNumerical ? '- Numerical/calculation questions' : ''}
   ${analysis.hasLists ? '- List/categorization questions' : ''}
   - Cause-effect relationships
   - Compare/contrast concepts
   - Application scenarios

Return ONLY valid JSON array format:
[{"question":"...", "options":["A","B","C","D"], "answer_index":0, "explanation_short":"...", "difficulty":"easy|medium|hard"}]

CONTENT:
${content}`;

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          {
            role: 'system',
            content: 'You are an expert educational assessment creator. Generate diverse, high-quality multiple-choice questions that test comprehension at multiple cognitive levels. Return ONLY valid JSON arrays.'
          },
          {
            role: 'user',
            content: enhancedPrompt
          }
        ],
      }),
    });

    const data = await response.json();
    const questionsText = data.choices[0].message.content;
    let questions;

    try {
      // Clean and parse JSON
      const cleanedText = questionsText
        .replace(/```json\n?|```\n?/g, '')
        .replace(/^\s*```|\s*```$/g, '')
        .trim();
      
      questions = JSON.parse(cleanedText);
    } catch (parseError) {
      console.error('JSON parsing failed:', parseError);
      // Fallback: generate minimum questions
      questions = [
        {
          question: "What is the main topic discussed in this content?",
          options: ["Topic A", "Topic B", "Topic C", "Topic D"], 
          answer_index: 0,
          explanation_short: "Based on the content analysis.",
          difficulty: "easy"
        }
      ];
    }

    // Validate questions array
    if (!Array.isArray(questions) || questions.length === 0) {
      throw new Error('Failed to generate valid questions');
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const authHeader = req.headers.get('Authorization')!;
    const token = authHeader.replace('Bearer ', '');
    const { data: { user } } = await supabase.auth.getUser(token);

    // Store quiz with metadata
    const { data: quiz, error } = await supabase.from('quizzes').insert({
      user_id: user!.id,
      note_id: noteId,
      title: `Quiz: ${title} (${questions.length} questions)`,
      questions,
      metadata: {
        generated_count: questions.length,
        content_analysis: analysis,
        generation_date: new Date().toISOString()
      }
    }).select().single();

    if (error) throw error;

    return new Response(JSON.stringify({ 
      quizId: quiz.id,
      questionCount: questions.length,
      analysis: analysis
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('Quiz generation error:', message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
