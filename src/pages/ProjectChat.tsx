
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { FormEvent } from "react";

import {
  useNavigate,
  useParams,
  Link,
} from "react-router-dom";

import {
  ArrowLeft,
  BrainCircuit,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileText,
  LoaderCircle,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";

import { getProjectFiles } from "../services/fileStorage";


interface Project {
  id: string;
  name: string;
  description: string;
  category: string;
  createdAt: string;
}


interface ChatSource {
  source_id?: string;
  source_number?: number;
  file_id: string;
  filename: string;
  location: string;
  chunk_index?: number;
  snippet?: string;
  passage?: string;
  matched_terms: string[];
  similarity_score: number;
}


interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: ChatSource[];
  includeSources?: boolean;
  createdAt: string;
}


const PROJECTS_STORAGE_KEY = "lisca-projects";


function getChatStorageKey(projectId: string) {
  return `lisca-chat-${projectId}`;
}


function loadProjects(): Project[] {
  try {
    const saved = localStorage.getItem(
      PROJECTS_STORAGE_KEY
    );

    if (!saved) {
      return [];
    }

    const parsed: unknown = JSON.parse(saved);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item): item is Project =>
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.description === "string" &&
        typeof item.category === "string" &&
        typeof item.createdAt === "string"
    );

  } catch {
    return [];
  }
}


function loadChatHistory(projectId: string): ChatMessage[] {
  try {
    const saved = localStorage.getItem(
      getChatStorageKey(projectId)
    );

    if (!saved) {
      return [];
    }

    const parsed: unknown = JSON.parse(saved);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item): item is ChatMessage =>
        typeof item.id === "string" &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        Array.isArray(item.sources) &&
        typeof item.createdAt === "string"
    );

  } catch {
    return [];
  }
}


export default function ProjectChat() {
  const { projectId } = useParams();

  const navigate = useNavigate();

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [projects] = useState<Project[]>(loadProjects);

  const [messages, setMessages] = useState<ChatMessage[]>(
    () => projectId ? loadChatHistory(projectId) : []
  );

  const [question, setQuestion] = useState("");

  const [isSending, setIsSending] = useState(false);

  const [error, setError] = useState("");

  // Source preview and download states.
  const [selectedSource, setSelectedSource] =
    useState<ChatSource | null>(null);

  const [downloadingSource, setDownloadingSource] =
    useState<string | null>(null);

  const [sourceError, setSourceError] = useState("");


  const currentProject = useMemo(
    () => projects.find(
      (project) => project.id === projectId
    ),
    [projects, projectId]
  );


  // Load the correct conversation when switching projects.
  useEffect(() => {
    if (!projectId) {
      setMessages([]);
      return;
    }

    setMessages(loadChatHistory(projectId));

    setQuestion("");

    setError("");

    setSelectedSource(null);

    setSourceError("");

  }, [projectId]);


  // Save each project's conversation separately.
  useEffect(() => {
    if (projectId) {
      localStorage.setItem(
        getChatStorageKey(projectId),
        JSON.stringify(messages)
      );
    }
  }, [messages, projectId]);


  // Keep the latest message visible.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, isSending]);


  // Send the question to LISCA's FastAPI backend.
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || !projectId || isSending) {
      return;
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmedQuestion,
      sources: [],
      createdAt: new Date().toISOString(),
    };


    // Send the previous conversation to the backend.
    // Only the latest eight messages are included.
    const conversationHistory = messages
      .slice(-8)
      .map((message) => ({
        role: message.role,
        content: message.content,
      }));


    setMessages((previous) => [
      ...previous,
      userMessage,
    ]);

    setQuestion("");

    setError("");

    setIsSending(true);


    try {
      const response = await fetch(
        `http://127.0.0.1:8000/api/projects/${encodeURIComponent(projectId)}/chat`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            question: trimmedQuestion,
            history: conversationHistory,
          }),
        }
      );


      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail ||
          "LISCA could not process your question."
        );
      }


      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),

        role: "assistant",

        content: result.answer,

        sources: Array.isArray(result.sources)
          ? result.sources
          : [],

        includeSources: result.include_sources === true,

        createdAt: new Date().toISOString(),
      };


      setMessages((previous) => [
        ...previous,
        assistantMessage,
      ]);

    } catch (requestError) {
      console.error(
        "LISCA chat error:",
        requestError
      );

      // Remove the unsent message so the user can retry.
      setMessages((previous) =>
        previous.filter(
          (message) => message.id !== userMessage.id
        )
      );

      setQuestion(trimmedQuestion);

      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to connect to LISCA."
      );

    } finally {
      setIsSending(false);
    }
  }


  // Clear this project's conversation only.
  function clearConversation() {
    const confirmed = window.confirm(
      "Are you sure you want to clear this project's conversation?"
    );

    if (!confirmed) {
      return;
    }

    setMessages([]);

    setError("");

    setSelectedSource(null);

    setSourceError("");
  }


  // Download the original file from browser IndexedDB storage.
  async function handleDownloadSource(
    source: ChatSource
  ) {
    if (!projectId) {
      return;
    }

    setSourceError("");

    setDownloadingSource(source.file_id);

    try {
      const projectFiles = await getProjectFiles(
        projectId
      );

      const originalFile = projectFiles.find(
        (file) => file.id === source.file_id
      );

      if (!originalFile) {
        throw new Error(
          "The original file is not available in browser storage. " +
          "It may have been removed or uploaded from another browser."
        );
      }


      const downloadUrl = URL.createObjectURL(
        originalFile.blob
      );

      const downloadLink = document.createElement("a");

      downloadLink.href = downloadUrl;

      downloadLink.download = originalFile.name;

      document.body.appendChild(downloadLink);

      downloadLink.click();

      downloadLink.remove();


      // Give the browser time to process the download.
      window.setTimeout(() => {
        URL.revokeObjectURL(downloadUrl);
      }, 1000);

    } catch (downloadError) {
      console.error(
        "Source download error:",
        downloadError
      );

      setSourceError(
        downloadError instanceof Error
          ? downloadError.message
          : "Unable to download the original document."
      );

    } finally {
      setDownloadingSource(null);
    }
  }


  // Handle an unavailable or incorrect project.
  if (!currentProject) {
    return (
      <div className="placeholder-page">

        <div className="placeholder-icon">
          <MessageSquare size={28} />
        </div>

        <h2>Project not found</h2>

        <p>
          This project is not available in your current
          browser workspace.
        </p>

        <Link
          to="/projects"
          className="primary-button"
        >
          <ArrowLeft size={16} />
          Back to projects
        </Link>

      </div>
    );
  }


  return (
    <div className="project-chat-page">

      {/* Chat heading */}
      <section className="project-chat-header">

        <div className="project-chat-heading">

          <Link
            to={`/projects/${projectId}`}
            className="chat-back-button"
            title="Back to project"
          >
            <ArrowLeft size={18} />
          </Link>

          <div className="chat-heading-icon">
            <BrainCircuit size={23} />
          </div>

          <div>
            <h1>LISCA AI Assistant</h1>

            <p>
              Ask questions about {currentProject.name}
            </p>
          </div>

        </div>


        <div className="chat-header-actions">

          <div className="chat-project-selector">

            <select
              value={projectId}
              aria-label="Select project"
              onChange={(event) =>
                navigate(
                  `/projects/${encodeURIComponent(event.target.value)}/chat`
                )
              }
            >
              {projects.map((project) => (
                <option
                  key={project.id}
                  value={project.id}
                >
                  {project.name}
                </option>
              ))}
            </select>

            <ChevronDown size={15} />

          </div>


          <button
            type="button"
            className="chat-clear-button"
            onClick={clearConversation}
            disabled={messages.length === 0 || isSending}
            title="Clear conversation"
          >
            <Trash2 size={16} />
          </button>

        </div>

      </section>


      {/* AI model status */}
      <div className="chat-model-status">

        <span className="chat-status-dot" />

        <span>
          Qwen 2.5 1.5B
        </span>

        <span className="chat-status-divider">
          ·
        </span>

        <span>
          Running locally with Ollama
        </span>

      </div>


      {/* Conversation area */}
      <section className="chat-conversation">

        {messages.length === 0 ? (

          <div className="chat-empty-state">

            <div className="chat-empty-icon">
              <Sparkles size={30} />
            </div>

            <span className="eyebrow">
              PROJECT INTELLIGENCE
            </span>

            <h2>
              What would you like to explore?
            </h2>

            <p>
              Ask LISCA about your uploaded documents,
              research, methodology, findings or project ideas.
            </p>


            <div className="chat-suggestion-grid">

              {[
                "Summarise the main ideas in my documents.",
                "Explain the project methodology.",
                "What are the major findings?",
                "Identify important challenges in this project.",
              ].map((suggestion) => (

                <button
                  key={suggestion}
                  type="button"
                  className="chat-suggestion"
                  onClick={() => setQuestion(suggestion)}
                >
                  <Sparkles size={15} />

                  <span>
                    {suggestion}
                  </span>
                </button>

              ))}

            </div>

          </div>

        ) : (

          <div className="chat-message-list">

            {messages.map((message) => (

              <article
                key={message.id}
                className={`chat-message ${message.role}`}
              >

                <div className="chat-message-avatar">

                  {message.role === "assistant" && message.includeSources ? (
                    <Sparkles size={18} />
                  ) : (
                    <User size={18} />
                  )}

                </div>


                <div className="chat-message-content">

                  <div className="chat-message-name">

                    {message.role === "assistant"
                      ? "LISCA"
                      : "You"}

                    <span>
                      {new Date(
                        message.createdAt
                      ).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>

                  </div>


                  <div className="chat-message-text">
                    {message.role === "assistant" ? (
                      <>
                        {message.content
                          .split(/(\[Source\s+\d+\])/gi)
                          .map((part, partIndex) => {
                            const citationMatch = part.match(
                              /^\[Source\s+(\d+)\]$/i
                            );

                            if (!citationMatch) {
                              return (
                                <span key={`text-${partIndex}`}>
                                  {part}
                                </span>
                              );
                            }

                            const citationNumber = Number(citationMatch[1]);

                            const matchingSource = message.sources.find(
                              (source, sourceIndex) =>
                                (source.source_number ?? sourceIndex + 1) ===
                                citationNumber
                            );

                            if (!matchingSource) {
                              return (
                                <span key={`citation-${partIndex}`}>
                                  {part}
                                </span>
                              );
                            }

                            return (
                              <button
                                key={`citation-${partIndex}`}
                                type="button"
                                className="chat-inline-citation"
                                onClick={() => {
                                  setSourceError("");
                                  setSelectedSource(matchingSource);
                                }}
                                title={`Open ${matchingSource.filename}`}
                              >
                                {part}
                              </button>
                            );
                          })}
                      </>
                    ) : (
                      message.content
                    )}
                  </div>

                  {/* Fallback references when the model omits inline citations. */}
                  {message.role === "assistant" &&
                    message.includeSources === true &&
                    message.sources.length > 0 &&
                    !/\[Source\s+\d+\]/i.test(message.content) && (
                      <div className="chat-inline-reference-list">
                        <span className="chat-inline-reference-label">
                          References:
                        </span>

                        {message.sources.map((source, sourceIndex) => (
                          <button
                            key={
                              source.source_id ||
                              `inline-reference-${source.file_id}-${sourceIndex}`
                            }
                            type="button"
                            className="chat-inline-citation"
                            onClick={() => {
                              setSourceError("");
                              setSelectedSource(source);
                            }}
                            title={`Open ${source.filename}`}
                          >
                            [Source {source.source_number ?? sourceIndex + 1}]
                          </button>
                        ))}
                      </div>
                    )}


                  {/* Document source references */}
                  {message.includeSources === true && message.sources.length > 0 && (

                    <div className="chat-sources">

                      <div className="chat-sources-heading">

                        <FileText size={15} />

                        Sources used ({message.sources.length})

                      </div>


                      {message.sources.map(
                        (source, index) => (

                          <div
                            className="chat-source-card"
                            key={
                              source.source_id ||
                              `${source.file_id}-${source.location}-${index}`
                            }
                          >

                            <FileText size={18} />


                            <div className="chat-source-info">

                              <strong>
                                Source {source.source_number ?? index + 1}:{" "}
                                {source.filename}
                              </strong>

                              <span>
                                {source.location}
                              </span>


                              <span className="chat-source-actions">

                                <button
                                  type="button"
                                  onClick={() => {
                                    setSourceError("");
                                    setSelectedSource(source);
                                  }}
                                >
                                  <Eye size={14} />
                                  Preview
                                </button>


                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDownloadSource(source)
                                  }
                                  disabled={
                                    downloadingSource === source.file_id
                                  }
                                >

                                  {downloadingSource === source.file_id ? (
                                    <LoaderCircle
                                      size={14}
                                      className="upload-spinner"
                                    />
                                  ) : (
                                    <Download size={14} />
                                  )}

                                  Download original

                                </button>

                              </span>

                            </div>


                            <Check
                              size={15}
                              className="source-check"
                            />

                          </div>

                        )
                      )}

                    </div>

                  )}

                </div>

              </article>

            ))}


            {/* AI loading indicator */}
            {isSending && (

              <div className="chat-loading-message">

                <div className="chat-message-avatar assistant-avatar">
                  <Sparkles size={18} />
                </div>

                <div>
                  <strong>
                    LISCA is thinking...
                  </strong>

                  <p>
                    Searching project documents and
                    preparing your answer.
                  </p>

                  <LoaderCircle
                    size={17}
                    className="upload-spinner"
                  />
                </div>

              </div>

            )}


            <div ref={messagesEndRef} />

          </div>

        )}


        {error && (
          <div
            className="chat-error-message"
            role="alert"
          >
            {error}
          </div>
        )}

      </section>


      {/* Message composer */}
      <section className="chat-composer-section">

        <form
          className="chat-composer"
          onSubmit={handleSubmit}
        >

          <textarea
            value={question}
            onChange={(event) =>
              setQuestion(event.target.value)
            }
            placeholder={`Ask LISCA about ${currentProject.name}...`}
            rows={2}
            maxLength={2000}
            disabled={isSending}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();

                event.currentTarget.form?.requestSubmit();
              }
            }}
          />


          <div className="chat-composer-footer">

            <span>
              Enter to send · Shift + Enter for a new line
            </span>

            <button
              type="submit"
              className="chat-send-button"
              disabled={!question.trim() || isSending}
              aria-label="Send message"
            >
              <Send size={17} />
              Send
            </button>

          </div>

        </form>


        <p className="chat-disclaimer">
          LISCA uses retrieved project documents to support
          its answers. Always verify important information
          against the original sources.
        </p>

      </section>


      {/* Document source preview panel */}
      {selectedSource && (

        <div
          className="source-preview-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedSource(null);
            }
          }}
        >

          <section
            className="source-preview-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="source-preview-title"
          >

            <header className="source-preview-header">

              <div>
                <span className="eyebrow">
                  DOCUMENT REFERENCE
                </span>

                <h2 id="source-preview-title">
                  Source {selectedSource.source_number ?? ""}
                </h2>
              </div>


              <button
                type="button"
                className="source-preview-close"
                onClick={() => setSelectedSource(null)}
                aria-label="Close preview"
              >
                <X size={19} />
              </button>

            </header>


            {/* Document information */}
            <div className="source-preview-document">

              <FileText size={21} />

              <div>
                <strong>
                  {selectedSource.filename}
                </strong>

                <span>
                  {selectedSource.location}
                </span>
              </div>

            </div>


            {/* Retrieved document passage */}
            <div className="source-preview-content">

              <h3>
                Retrieved document passage
              </h3>

              <p>
                {selectedSource.passage ||
                  selectedSource.snippet ||
                  "No passage preview is available for this source."}
              </p>

            </div>


            {/* Download error */}
            {sourceError && (

              <div
                className="chat-error-message"
                role="alert"
              >
                {sourceError}
              </div>

            )}


            {/* Preview footer */}
            <footer className="source-preview-footer">

              <button
                type="button"
                className="chat-send-button"
                onClick={() =>
                  handleDownloadSource(selectedSource)
                }
                disabled={
                  downloadingSource === selectedSource.file_id
                }
              >

                {downloadingSource === selectedSource.file_id ? (
                  <LoaderCircle
                    size={16}
                    className="upload-spinner"
                  />
                ) : (
                  <Download size={16} />
                )}

                Download original document

              </button>

            </footer>

          </section>

        </div>

      )}

    </div>
  );
}
