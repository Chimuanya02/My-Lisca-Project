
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

import {
  downloadBackendProjectFile,
} from "../services/fileStorage";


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



function getChatStorageKey(projectId: string) {
  return `lisca-chat-${projectId}`;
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

  const [projects, setProjects] = useState<Project[]>([]);
const [isLoadingProjects, setIsLoadingProjects] = useState(true);

// Load projects from the backend database.
useEffect(() => {
  const controller = new AbortController();

  async function fetchProjects() {
    try {
      const response = await fetch(
        "http://127.0.0.1:8000/api/projects",
        {
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error("Unable to load projects.");
      }

      const data: Project[] = await response.json();

      setProjects(data);

    } catch (error) {
      if (
        error instanceof Error &&
        error.name !== "AbortError"
      ) {
        console.error("Project loading error:", error);
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingProjects(false);
      }
    }
  }

  fetchProjects();

  return () => controller.abort();
}, []);

  const [messages, setMessages] = useState<ChatMessage[]>(
    () => projectId ? loadChatHistory(projectId) : []
  );

  const [isLoadingHistory, setIsLoadingHistory] = useState(true);

const [historyLoadedFor, setHistoryLoadedFor] = useState<string | null>(
  null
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


 // Load persistent chat history from the backend.
// If no backend history exists, migrate the old localStorage conversation.
useEffect(() => {
  if (!projectId) {
    setMessages([]);
    setHistoryLoadedFor(null);
    setIsLoadingHistory(false);
    return;
  }

  const controller = new AbortController();

  async function loadConversation() {
    setIsLoadingHistory(true);
    setHistoryLoadedFor(null);
    setMessages([]);
    setQuestion("");
    setError("");
    setSelectedSource(null);
    setSourceError("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/api/projects/${encodeURIComponent(projectId!)}/chat/history`,
        {
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error("Unable to retrieve saved conversation.");
      }

      const result = await response.json();

      let savedMessages: ChatMessage[] = Array.isArray(result.messages)
        ? result.messages
        : [];

      // Migrate existing browser history if the backend is empty.
      if (savedMessages.length === 0) {
        const legacyMessages = loadChatHistory(projectId!);

        if (legacyMessages.length > 0) {
          const migrationResponse = await fetch(
            `http://127.0.0.1:8000/api/projects/${encodeURIComponent(projectId!)}/chat/history`,
            {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
              },
              signal: controller.signal,
              body: JSON.stringify({
                messages: legacyMessages.map((message) => ({
                  id: message.id,
                  role: message.role,
                  content: message.content,
                  sources: message.sources,
                  includeSources: message.includeSources ?? false,
                  createdAt: message.createdAt,
                })),
              }),
            }
          );

          if (!migrationResponse.ok) {
            throw new Error("Unable to migrate your previous conversation.");
          }

          savedMessages = legacyMessages;
        }
      }

      if (controller.signal.aborted) return;

      setMessages(savedMessages);
      setHistoryLoadedFor(projectId!);

      // Keep a local backup of the successfully retrieved history.
      localStorage.setItem(
        getChatStorageKey(projectId!),
        JSON.stringify(savedMessages)
      );

    } catch (loadError) {
      if (
        loadError instanceof Error &&
        loadError.name !== "AbortError"
      ) {
        console.error("Chat history loading error:", loadError);
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load your conversation."
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingHistory(false);
      }
    }
  }

  loadConversation();

  return () => controller.abort();
}, [projectId]);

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

    if (
      !trimmedQuestion ||
      !projectId ||
      isSending ||
      historyLoadedFor !== projectId
    ) {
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

    setMessages((previous) => [...previous, userMessage]);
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

      const updatedMessages = [...messages, userMessage, assistantMessage];

      setMessages(updatedMessages);

      // Save the completed exchange to SQLite.
      const historyResponse = await fetch(
        `http://127.0.0.1:8000/api/projects/${encodeURIComponent(projectId)}/chat/history`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messages: updatedMessages.map((message) => ({
              id: message.id,
              role: message.role,
              content: message.content,
              sources: message.sources,
              includeSources: message.includeSources ?? false,
              createdAt: message.createdAt,
            })),
          }),
        }
      );

      if (!historyResponse.ok) {
        setError(
          "Your answer was generated, but LISCA couldn't save the conversation. Please check your backend connection."
        );
      }

      // Always keep a browser backup.
      localStorage.setItem(
        getChatStorageKey(projectId),
        JSON.stringify(updatedMessages)
      );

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
  async function clearConversation() {
    if (!projectId || isSending || messages.length === 0) {
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to clear this project's conversation?"
    );

    if (!confirmed) {
      return;
    }

    setError("");

    try {
      const response = await fetch(
        `http://127.0.0.1:8000/api/projects/${encodeURIComponent(projectId)}/chat/history`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        throw new Error("Unable to clear the saved conversation.");
      }

      setMessages([]);

      localStorage.removeItem(
        getChatStorageKey(projectId)
      );

      setSelectedSource(null);
      setSourceError("");

    } catch (clearError) {
      console.error("Conversation clearing error:", clearError);

      setError(
        clearError instanceof Error
          ? clearError.message
          : "Unable to clear conversation."
      );
    }
  }


  // Download the original file from browser IndexedDB storage.
  // Download the original file from backend storage.
async function handleDownloadSource(
  source: ChatSource
) {
  if (!projectId) {
    return;
  }

  setSourceError("");
  setDownloadingSource(source.file_id);

  try {
    const fileBlob = await downloadBackendProjectFile(
      projectId,
      source.file_id
    );

    const downloadUrl = URL.createObjectURL(fileBlob);

    const downloadLink = document.createElement("a");

    downloadLink.href = downloadUrl;
    downloadLink.download = source.filename;

    document.body.appendChild(downloadLink);

    downloadLink.click();

    downloadLink.remove();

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
  if (isLoadingProjects) {
    return (
      <div className="placeholder-page" aria-live="polite">
        <div className="placeholder-icon">
          <LoaderCircle size={28} className="upload-spinner" />
        </div>
        <p>Loading projects...</p>
      </div>
    );
  }

  if (isLoadingHistory) {
    return (
      <div className="placeholder-page" aria-live="polite">
        <div className="placeholder-icon">
          <LoaderCircle
            size={28}
            className="upload-spinner"
          />
        </div>

        <h2>Loading conversation...</h2>

        <p>
          LISCA is retrieving your saved project conversation.
        </p>
      </div>
    );
  }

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
            onClick={() => void clearConversation()}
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
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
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
