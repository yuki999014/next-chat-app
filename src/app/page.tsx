'use client'

import { IoIosAdd } from 'react-icons/io'
import { v4 as uuidv4 } from 'uuid'
import { useState } from 'react'

interface Room {
  id: string
  name: string
  chatHistory: ChatMessage[]
}
interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
}

export default function Home() {
  const [question, setQuestion] = useState('')
  const [rooms, setRooms] = useState<Room[]>([])
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null)

  const getCurrentRoomChatHistory = () => {
    if (!currentRoomId) return []
    const currentRoom = rooms.find(room => room.id === currentRoomId)
    return currentRoom?.chatHistory || []
  }

  const addNewRoom = () => {
    const newRoom = {
      id: uuidv4(),
      name: `会話 ${rooms.length + 1}`,
      chatHistory: []
    }
    setRooms([...rooms, newRoom])
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!question.trim() || !currentRoomId) return

    const userMessage: ChatMessage = {
      id: uuidv4(),
      role: 'user',
      content: question,
    }
    
    const updatedRooms = rooms.map(room => 
      room.id === currentRoomId 
        ? { ...room, chatHistory: [...room.chatHistory, userMessage] }
        : room
    )
    setRooms(updatedRooms)

    setQuestion('')

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: question,
          chatHistory: getCurrentRoomChatHistory()
        }),
      })

      if (!response.ok) {
        throw new Error('API request failed')
      }

      const reader = response.body?.getReader()
      if (!reader) {
        throw new Error('No response body')
      }

      let accumulatedContent = ''
      let isFirstChunk = true
      
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = new TextDecoder().decode(value)
        const lines = chunk.split('\n')
        
        for (const line of lines) {
          if (!line.trim()) continue
          
          if (line.startsWith('data: ')) {
            try {
              const jsonStr = line.slice(6)
              if (jsonStr.trim()) {
                const data = JSON.parse(jsonStr)
                if (data.content) {
                  accumulatedContent += data.content
                  
                  if (isFirstChunk) {
                    const aiMessage: ChatMessage = {
                      id: uuidv4(),
                      role: 'assistant',
                      content: accumulatedContent,
                    }
                    
                    setRooms(prevRooms => 
                      prevRooms.map(room => 
                        room.id === currentRoomId 
                          ? { ...room, chatHistory: [...room.chatHistory, aiMessage] }
                          : room
                      )
                    )
                    isFirstChunk = false
                  } else {
                    setRooms(prevRooms => 
                      prevRooms.map(room => 
                        room.id === currentRoomId 
                          ? {
                              ...room,
                              chatHistory: room.chatHistory.map((msg, index) => 
                                index === room.chatHistory.length - 1 && msg.role === 'assistant'
                                  ? { ...msg, content: accumulatedContent }
                                  : msg
                              )
                            }
                          : room
                      )
                    )
                  }
                }
              }
            } catch (e) {
              console.error('Failed to parse streaming data:', e)
            }
          }
        }
      }
    } catch (error) {
      console.error('Error calling streaming API:', error)
      
      const errorMessage: ChatMessage = {
        id: uuidv4(),
        role: 'assistant',
        content: 'エラーが発生しました。しばらく時間をおいてから再度お試しください。',
      }
      
      setRooms(prevRooms => 
        prevRooms.map(room => 
          room.id === currentRoomId 
            ? { ...room, chatHistory: [...room.chatHistory, errorMessage] }
            : room
        )
      )
    }
  }

  const selectRoom = (roomId: string) => {
    setCurrentRoomId(roomId)
  }

  return (
      <div className="flex h-screen overflow-hidden">
        <div className="bg-myColor w-1/5 min-w-[180px]">
          <button
            onClick={addNewRoom}
            className="bg-white rounded-md w-5/6 h-1/24 flex items-center justify-center gap-1 mx-auto mt-6 min-w-[130px]"
          >
            新しい会話
            <IoIosAdd className="h-6 w-6"/>
          </button>

          {rooms.map((room) => (
            <button
              key={room.id}
              onClick={() => selectRoom(room.id)}
              className="bg-white rounded-md w-5/6 h-1/24 flex items-center justify-center mx-auto mt-1 min-w-[130px]"
            >
              <span className="truncate">{room.name}</span>
            </button>
          ))}
    
        </div>
        <main className="w-4/5 h-full relative">
          <div className="p-4 overflow-y-auto h-full">
            <div className="space-y-4 mt-4 h-full flex-col flex pb-10">
              {getCurrentRoomChatHistory().map((message) => (
                <div key={message.id} className={`p-3 rounded-lg ${
                  message.role === 'user' ? 'bg-blue-100 ml-auto max-w-xs' : 'bg-gray-100 mr-auto max-w-xs'
                  }`}
                >
                  <p className="text-sm">{message.content}</p>
                </div>
              ))}
            </div>
          </div>
          
          <form onSubmit={handleSubmit} className="absolute bottom-8 w-3/4 left-1/2 transform -translate-x-1/2 flex items-center gap-2">
            <input 
              type="text" 
              placeholder="Message" 
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="border bg-myColor rounded-full w-2/3 px-4 py-2 min-w-[200px] focus:outline-none"
            />
            <button 
              type="submit"
              className="bg-black text-white px-4 py-2 rounded-full hover:bg-myColor"
            >
              Send
            </button>
          </form>
        </main>
      </div>
  );
}
