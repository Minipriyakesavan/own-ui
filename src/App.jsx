
import { useRef, useState } from 'react'
import axios from 'axios'

// Clean Markdown symbols from AI responses
function formatAIResponse(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

function App() {
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [chatTitle, setChatTitle] = useState('New Chat')
  const [loading, setLoading] = useState(false)
  const [conversationId, setConversationId] = useState(7)
  const [selectedFile, setSelectedFile] = useState(null)
  const [activeDocumentId, setActiveDocumentId] = useState(null)
  const [uploadMessage, setUploadMessage] = useState('')

  const fileInputRef = useRef(null)

  const USER_ID = 5
  const API_URL = 'http://127.0.0.1:8000'

  const handleSend = async (e) => {
    e.preventDefault()

    const userText = message.trim()
    const fileToUpload = selectedFile
    // Keep the uploaded document ID available for follow-up questions.
    let uploadedDocumentId = null

    if ((!userText && !fileToUpload) || loading) return

    const displayText = userText || `Please analyze ${fileToUpload.name}`

    setMessages((previous) => [
      ...previous,
      {
        role: 'user',
        content: displayText,
        filename: fileToUpload?.name || null,
      },
    ])

    setChatTitle(displayText.slice(0, 25))
    setMessage('')
    setLoading(true)
    setUploadMessage('')

    try {
      // Upload the selected document first
      if (fileToUpload) {
        setUploadMessage('Uploading document...')

        const formData = new FormData()
        formData.append('file', fileToUpload)

        const uploadResponse = await axios.post(
          `${API_URL}/upload-document?user_id=${USER_ID}`,
          formData
        )

        uploadedDocumentId = uploadResponse.data.document_id

        if (uploadedDocumentId == null) {
          throw new Error(
            'Upload succeeded, but the backend did not return document_id.'
          )
        }

        setActiveDocumentId(uploadedDocumentId)

        setSelectedFile(null)

        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }

        setUploadMessage('')
      }

      // Use the newly uploaded document, or the active document for follow-ups.
      const documentIdForChat =
        uploadedDocumentId ?? activeDocumentId

      // Send the question and document ID to FastAPI.
      const response = await axios.post(`${API_URL}/chat`, {
        user_id: USER_ID,
        message: displayText,
        provider: 'openai',
        conversation_id: conversationId,
        use_documents: documentIdForChat != null,
        document_id: documentIdForChat,
      })

      const data = response.data

      if (data.conversation_id) {
        setConversationId(data.conversation_id)
      }

      // Format the AI response
      let assistantContent = formatAIResponse(
        data.response || 'No response received.'
      )

      // Add source information
      if (data.sources?.length) {
        const sourceDetails = data.sources
          .map(
            (source) =>
              `Document ${source.document_id}, Page ${source.page_number}`
          )
          .filter(
            (value, index, array) => array.indexOf(value) === index
          )
          .join('\n')

        assistantContent += `\n\nSources:\n${sourceDetails}`
      }

      // Add follow-up question
      assistantContent += '\n\nWould you like more details?'

      setMessages((previous) => [
        ...previous,
        { role: 'assistant', content: assistantContent },
      ])
    } catch (error) {
      console.error('Chat or upload error:', error)

      const errorMessage =
        error.response?.data?.detail ||
        error.message ||
        'Request failed. Please check that the backend is running.'

      setMessages((previous) => [
        ...previous,
        {
          role: 'assistant',
          content: `Error: ${errorMessage}`,
        },
      ])
    } finally {
      setLoading(false)
      setUploadMessage('')
    }
  }

  const handleNewChat = () => {
    if (loading) return

    setMessages([])
    setMessage('')
    setChatTitle('New Chat')
    setConversationId(null)
    setSelectedFile(null)
    setActiveDocumentId(null)
    setUploadMessage('')

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]

    if (!file) return

    setSelectedFile(file)
    setUploadMessage('')
  }

  const removeFile = () => {
    setSelectedFile(null)
    setUploadMessage('')

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div className="chat-app d-flex">
      <aside className="sidebar d-flex flex-column p-3">
        <h4 className="mb-4">🤖 Mini AI</h4>

        <button
          className="btn btn-light text-start mb-4"
          onClick={handleNewChat}
          disabled={loading}
        >
          + New Chat
        </button>

        <p className="small text-secondary">CURRENT CHAT</p>

        <div className="btn btn-outline-light text-start text-truncate">
          {chatTitle}
        </div>

        <div className="mt-auto small text-secondary">
          Powered by FastAPI
        </div>
      </aside>

      <main className="chat-main d-flex flex-column">
        <header className="chat-header border-bottom px-4 py-3 d-flex justify-content-between align-items-center">
          <div>
            <h5 className="mb-1">Mini AI Chatbot</h5>
            <small className="text-secondary">
              Ask questions or attach a document
            </small>
          </div>

          <span
            className={`badge ${
              loading ? 'text-bg-warning' : 'text-bg-success'
            }`}
          >
            {loading ? 'Working...' : 'Ready'}
          </span>
        </header>

        <section className="messages-area flex-grow-1 p-4">
          {messages.length === 0 ? (
            <div className="welcome-message text-center">
              <div className="display-4 mb-3">💬</div>
              <h3>How can I help you today?</h3>
              <p className="text-secondary">
                Ask a question or attach a document below.
              </p>
            </div>
          ) : (
            messages.map((item, index) => (
              <div
                key={index}
                className={`d-flex mb-3 ${
                  item.role === 'user'
                    ? 'justify-content-end'
                    : 'justify-content-start'
                }`}
              >
                <div className="message-bubble">
                  {item.filename && (
                    <div className="attached-file-in-message mb-2">
                      📄 {item.filename}
                    </div>
                  )}

                  <div className="message-content">
                    {item.content}
                  </div>
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="text-secondary mb-3">
              {uploadMessage || 'Mini AI is thinking...'}
            </div>
          )}
        </section>

        <footer className="composer p-3 border-top">
          {/* Selected document preview */}
          {selectedFile && (
            <div className="attachment-preview mb-3">
              <div className="attachment-icon">📄</div>

              <div className="attachment-info">
                <div className="attachment-name">
                  {selectedFile.name}
                </div>
                <small className="text-secondary">
                  {(selectedFile.size / 1024).toFixed(1)} KB
                </small>
              </div>

              <button
                type="button"
                className="remove-attachment"
                onClick={removeFile}
                disabled={loading}
                aria-label="Remove attachment"
                title="Remove attachment"
              >
                ×
              </button>
            </div>
          )}

          {uploadMessage && (
            <p className="small text-primary mb-2" role="status">
              {uploadMessage}
            </p>
          )}

          <form onSubmit={handleSend} className="chat-composer">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.csv,.xlsx,.xls"
              className="visually-hidden"
              onChange={handleFileSelect}
              disabled={loading}
            />

            <button
              type="button"
              className="upload-icon-button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              aria-label="Attach a document"
              title="Attach a document"
            >
              <svg
                width="23"
                height="23"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.82-2.83l8.49-8.48" />
              </svg>
            </button>

            <input
              type="text"
              className="form-control chat-input"
              placeholder="Message Mini AI..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={loading}
            />

            <button
              type="submit"
              className="btn btn-primary send-button"
              disabled={(!message.trim() && !selectedFile) || loading}
              aria-label="Send message"
            >
              {loading ? '...' : '↑'}
            </button>
          </form>

          <p className="text-secondary text-center small mt-2 mb-0">
            AI can make mistakes. Check important information.
          </p>
        </footer>
      </main>
    </div>
  )
}

export default App
