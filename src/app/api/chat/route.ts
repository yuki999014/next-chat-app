import { NextRequest } from 'next/server'
import { chatStream } from '@/lib/openai'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
}

export async function POST(request: NextRequest) {
  try {
    const { prompt, chatHistory } = await request.json()
    
    if (!prompt?.trim()) {
      return new Response('プロンプトが未入力です', { status: 400 })
    }

    const fullPrompt = createFullPrompt(prompt, chatHistory || [])
    
    const stream = await chatStream(fullPrompt)
    
    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const content = chunk.choices[0]?.delta?.content
            if (content) {
              controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ content })}\n`))
            }
          }
          controller.close()
        } catch (error) {
          console.error('OpenAI Streaming Error:', error)
          controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ error: 'AIサービスでエラーが発生しました' })}\n`))
          controller.close()
        }
      }
    })

    return new Response(readableStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    })
  } catch (error) {
    console.error('API Error:', error)
    return new Response('サーバーエラーが発生しました', { status: 500 })
  }
}

function createFullPrompt(newQuestion: string, chatHistory: ChatMessage[]): string {
  if (chatHistory.length === 0) {
    return newQuestion
  }

  const conversationHistory = chatHistory
    .map(msg => `${msg.role === 'user' ? 'ユーザー' : 'AI'}: ${msg.content}`)
    .join('\n')

  return `以下の会話履歴を参考にして、最後の質問に答えてください：
    ${conversationHistory}
    ユーザー: ${newQuestion}
    AI:`
}
