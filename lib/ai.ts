export type GenerateColoringImageInput = {
  prompt: string;
  theme: string;
  complexity: 'very simple' | 'simple' | 'medium';
  labelWidthMm: number;
  labelHeightMm: number;
};

type OpenAiImageResponse = {
  data?: Array<{ b64_json?: string }>;
  error?: { message?: string };
};

export async function generateColoringImage(input: GenerateColoringImageInput): Promise<string> {
  const model = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1';

  const prompt = `Black and white kids coloring page for a small horizontal thermal label.

Subject: ${input.prompt}
Theme: ${input.theme}
Complexity: ${input.complexity}

Style constraints:
- cute kawaii sticker style
- one single centered subject
- no background scene
- thick clean black outlines
- pure white background
- no grey, no shading, no color
- simple large shapes, easy for a child to color
- high contrast line art
- designed for a ${input.labelWidthMm}mm x ${input.labelHeightMm}mm horizontal label
- leave safe white margins
- no text, no letters, no numbers, no logos, no signature`;

  const response = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      prompt,
      n: 1,
      size: '1536x1024',
      background: 'opaque',
      output_format: 'png',
    }),
  });

  const body = (await response.json().catch(() => ({}))) as OpenAiImageResponse;
  if (!response.ok) {
    throw new Error(body.error?.message || `Erreur OpenAI image ${response.status}`);
  }

  const base64 = body.data?.[0]?.b64_json;
  if (!base64) throw new Error('Aucune image retournée par OpenAI');
  return base64;
}
