
import { useEffect, useRef, useState } from "react";
import Auth from "./Auth";
import "./App.css";

const API_URL = "http://127.0.0.1:8000";

function App() {
  const fileInput = useRef(null);
  const profilePhotoInput = useRef(null);

const [profilePhoto, setProfilePhoto] = useState(
  () => localStorage.getItem("rv_profile_photo") || ""
);
    const [authData, setAuthData] = useState(() => {
    try {
      const saved = localStorage.getItem("rv_auth");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  function handleLogin(data) {
    localStorage.setItem("rv_auth", JSON.stringify(data));
    setAuthData(data);
  }

  function handleLogout() {
  localStorage.removeItem("rv_auth");
  setAuthData(null);
}
function handleProfilePhotoChange(event) {
  const selectedFile = event.target.files?.[0];

  if (!selectedFile) return;

  if (!selectedFile.type.startsWith("image/")) {
    alert("Please select a valid image.");
    return;
  }

  if (selectedFile.size > 5 * 1024 * 1024) {
    alert("Photo size must be less than 5 MB.");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    const photoData = reader.result;
    localStorage.setItem("rv_profile_photo", photoData);
    setProfilePhoto(photoData);
  };

  reader.readAsDataURL(selectedFile);
}
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recognitionRef = useRef(null);

  const [conversationMode, setConversationMode] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("idle");
  const conversationRef = useRef(false);
  const chatLoadingRef = useRef(false);
  const recognitionRunningRef = useRef(false);
  const speechRunningRef = useRef(false);
  const startListeningRef = useRef(null);
  const askVisionRef = useRef(null);


  const [page, setPage] = useState("Dashboard");
  const [image, setImage] = useState(null);
  const [file, setFile] = useState(null);
  const [selectedImages, setSelectedImages] = useState([]);
  const [activeImageId, setActiveImageId] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [isListening, setIsListening] = useState(false);
  const [language, setLanguage] = useState("hi-IN");

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      selectedImages.forEach((item) => URL.revokeObjectURL(item.url));
      if (recognitionRef.current) recognitionRef.current.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  function handleFiles(fileList) {
    const incomingFiles = Array.from(fileList || []);
    if (!incomingFiles.length) return;

    const validItems = [];
    const rejected = [];

    incomingFiles.forEach((selectedFile) => {
      if (!selectedFile.type.startsWith("image/")) {
        rejected.push(`${selectedFile.name}: not an image`);
        return;
      }
      if (selectedFile.size > 10 * 1024 * 1024) {
        rejected.push(`${selectedFile.name}: larger than 10 MB`);
        return;
      }

      const alreadyAdded = selectedImages.some(
        (item) =>
          item.file.name === selectedFile.name &&
          item.file.size === selectedFile.size &&
          item.file.lastModified === selectedFile.lastModified
      );
      if (alreadyAdded) return;

      validItems.push({
        id: `${selectedFile.name}-${selectedFile.lastModified}-${Math.random().toString(36).slice(2)}`,
        file: selectedFile,
        url: URL.createObjectURL(selectedFile),
      });
    });

    if (selectedImages.length + validItems.length > 20) {
      validItems.slice(Math.max(0, 20 - selectedImages.length)).forEach((item) =>
        URL.revokeObjectURL(item.url)
      );
      setError("You can upload up to 20 images at a time.");
      return;
    }

    if (validItems.length) {
      const mergedImages = [...selectedImages, ...validItems];
      const activeItem = selectedImages.length
        ? selectedImages.find((item) => item.id === activeImageId) || selectedImages[0]
        : validItems[0];

      setSelectedImages(mergedImages);
      if (!selectedImages.length) {
        setActiveImageId(activeItem.id);
        setFile(activeItem.file);
        setImage(activeItem.url);
        setResult(null);
        setMessages([]);
        setPage("AI Image Chat");
      }
    }

    setError(
      rejected.length
        ? `${rejected.length} file(s) skipped. Only image files up to 10 MB each are accepted.`
        : ""
    );
  }

  function selectImage(item) {
    if (!item) return;
    setActiveImageId(item.id);
    setFile(item.file);
    setImage(item.url);
    setResult(null);
    setMessages([]);
    setError("");
  }

  function removeImage(imageId) {
    const itemToRemove = selectedImages.find((item) => item.id === imageId);
    if (!itemToRemove) return;

    URL.revokeObjectURL(itemToRemove.url);
    const remaining = selectedImages.filter((item) => item.id !== imageId);
    setSelectedImages(remaining);

    if (activeImageId === imageId) {
      const nextItem = remaining[0] || null;
      setActiveImageId(nextItem?.id || null);
      setFile(nextItem?.file || null);
      setImage(nextItem?.url || null);
      setResult(null);
      setMessages([]);
    }
  }

  async function detectObjects() {
    if (!file) {
      setError("Please upload an image first.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API_URL}/detect`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Object detection failed.");
      }

      setResult(data);
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Backend connection failed. Start FastAPI on port 8000."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  }

  async function startCamera() {
    setCameraError("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera requires localhost or HTTPS and a supported browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraOn(true);
    } catch (err) {
      setCameraError(
        err.name === "NotAllowedError"
          ? "Camera permission denied. Allow camera access in browser settings."
          : "Could not start the camera. Check its connection and permissions."
      );
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) videoRef.current.srcObject = null;

    setCameraOn(false);
  }

  async function captureCameraFrame() {
    const video = videoRef.current;

    if (!video || !video.videoWidth || !video.videoHeight) {
      throw new Error("Camera is not ready yet. Please wait a moment.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88)
    );

    if (!blob) throw new Error("Could not capture a camera frame.");

    return new File([blob], "camera-frame.jpg", {
      type: "image/jpeg",
    });
  }


async function askVision(promptOverride) {
  const prompt = (promptOverride ?? question).trim();

  if (!prompt || chatLoadingRef.current) return;

  chatLoadingRef.current = true;
  setChatLoading(true);
  setError("");
  setVoiceStatus("thinking");

  try {
    const imageForQuestion =
      page === "Live Camera" && cameraOn
        ? await captureCameraFrame()
        : file;

    if (!imageForQuestion) {
      throw new Error("Please upload an image or enable the camera.");
    }

    const formData = new FormData();
    formData.append("image", imageForQuestion);
    formData.append("question", prompt);
    formData.append("history", JSON.stringify(messages.slice(-8)));

    const response = await fetch(`${API_URL}/vision-chat`, {
      method: "POST",
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "AI request failed.");
    }

    const answer = data.answer || "Sorry, I could not answer that.";

    setMessages((previous) => [
      ...previous,
      { role: "user", text: prompt },
      { role: "assistant", text: answer },
    ]);

    setQuestion("");

    if (conversationRef.current) {
      speak(answer, true);
    } else {
      setVoiceStatus("idle");
    }
  } catch (err) {
    setError(err.message || "Something went wrong.");
    setVoiceStatus("idle");
  } finally {
    chatLoadingRef.current = false;
    setChatLoading(false);

    if (conversationRef.current && !speechRunningRef.current) {
      setTimeout(() => startListeningRef.current?.(), 700);
    }
  }
}

askVisionRef.current = askVision;


function speak(text, resumeConversation = false) {
  if (!("speechSynthesis" in window)) {
    setError("Text-to-speech is not supported by this browser.");
    setVoiceStatus("idle");
    return;
  }

  window.speechSynthesis.cancel();

  const cleanText = text
    .replace(/\*\*/g, "")
    .replace(/[*_`#]/g, "")
    .trim();

  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = language;
  utterance.rate = 1;

  utterance.onstart = () => {
    speechRunningRef.current = true;
    setVoiceStatus("speaking");
  };

  utterance.onend = () => {
    speechRunningRef.current = false;

    if (resumeConversation && conversationRef.current) {
      setTimeout(() => {
        startListeningRef.current?.();
      }, 500);
    } else {
      setVoiceStatus("idle");
    }
  };

  utterance.onerror = () => {
    speechRunningRef.current = false;

    if (conversationRef.current) {
      setTimeout(() => {
        startListeningRef.current?.();
      }, 500);
    } else {
      setVoiceStatus("idle");
    }
  };

  window.speechSynthesis.speak(utterance);
}


function startListening() {
  if (
    !conversationRef.current ||
    chatLoadingRef.current ||
    speechRunningRef.current ||
    recognitionRunningRef.current
  ) {
    return;
  }

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    setError("Voice input is unavailable. Try Google Chrome.");
    stopConversation();
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = language;
  recognition.interimResults = false;
  recognition.continuous = false;

  recognitionRef.current = recognition;

  recognition.onstart = () => {
    recognitionRunningRef.current = true;
    setIsListening(true);
    setVoiceStatus("listening");
  };

  recognition.onresult = (event) => {
    const transcript =
      event.results?.[0]?.[0]?.transcript?.trim() || "";

    recognitionRunningRef.current = false;
    setIsListening(false);

    if (transcript && conversationRef.current) {
      setQuestion(transcript);
      askVisionRef.current?.(transcript);
    }
  };

  recognition.onerror = (event) => {
    recognitionRunningRef.current = false;
    setIsListening(false);

    if (
      event.error === "not-allowed" ||
      event.error === "service-not-allowed"
    ) {
      setError("Microphone permission denied. Allow microphone access.");
      stopConversation();
    }
  };

  recognition.onend = () => {
    recognitionRunningRef.current = false;
    setIsListening(false);

    if (
      conversationRef.current &&
      !chatLoadingRef.current &&
      !speechRunningRef.current
    ) {
      setTimeout(() => {
        startListeningRef.current?.();
      }, 700);
    }
  };

  try {
    recognition.start();
  } catch (error) {
    recognitionRunningRef.current = false;
    setIsListening(false);
    console.error("Speech recognition could not start:", error);
  }
}

startListeningRef.current = startListening;



function startConversation() {
  if (page === "Live Camera" && !cameraOn) {
    setError("Please enable the camera first.");
    return;
  }

  if (page !== "Live Camera" && !file) {
    setError("Please upload an image first.");
    return;
  }

  setError("");
  conversationRef.current = true;
  setConversationMode(true);
  setVoiceStatus("listening");

  startListeningRef.current?.();
}

function stopConversation() {
  conversationRef.current = false;
  setConversationMode(false);
  setVoiceStatus("idle");
  setIsListening(false);

  if (recognitionRef.current) {
    recognitionRef.current.onend = null;
    recognitionRef.current.onerror = null;

    try {
      recognitionRef.current.stop();
    } catch (error) {
      console.warn("Recognition already stopped.");
    }

    recognitionRef.current = null;
  }

  recognitionRunningRef.current = false;
  speechRunningRef.current = false;

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}


 const hasResetToken = new URLSearchParams(
  window.location.search
).has("reset_token");

if (!authData || hasResetToken) {
  return <Auth onLogin={handleLogin} />;
}


  const navItems = [
    ["Dashboard", "▦"],
    ["Image Processing", "▧"],
    ["Object Detection", "◎"],
    ["AI Image Chat", "✧"],
    ["Live Camera", "◉"],
    ["Detection History", "◷"],
  ];

  return (
    <div className="rv-app">
      <aside className="rv-sidebar">
        <div className="rv-brand">
          <div className="rv-brand-icon">◇</div>
          <div>
            <h2>RoboVision AI</h2>
            <small>INTELLIGENT VISION SYSTEM</small>
          </div>
        </div>

        <p className="rv-nav-label">WORKSPACE</p>

        <nav className="rv-nav">
          {navItems.map(([name, icon]) => (
            <button
              key={name}
              className={page === name ? "active" : ""}
              onClick={() => {
                setPage(name);
                setError("");
              }}
            >
              <span>{icon}</span>
              {name}
              {name === "Detection History" && result && (
                <small className="rv-count">1</small>
              )}
            </button>
          ))}
        </nav>

   

   <div className="rv-sidebar-bottom">
  <button
    type="button"
    className="rv-user"
    onClick={() => setPage("My Profile")}
    style={{
      width: "100%",
      border: "none",
      background: "transparent",
      color: "inherit",
      textAlign: "left",
      cursor: "pointer",
    }}
  >
   
   <span className="rv-avatar">
  {profilePhoto ? (
    <img
      src={profilePhoto}
      alt="User Profile"
      className="rv-sidebar-profile-photo"
    />
  ) : (
    (authData?.user?.name || "User").charAt(0).toUpperCase()
  )}
</span>

    <div>
      <strong>{authData?.user?.name || "Vision User"}</strong>
      <small>{authData?.user?.email || "Signed in"}</small>
    </div>
  </button>
</div>

      </aside>

      <main className="rv-main">
        <section className={`rv-content ${page === "Dashboard" ? "rv-dashboard-content" : ""}`}>
          <div className="rv-heading">
            <div>
              <p className="rv-eyebrow">● AI-POWERED ROBOTIC VISION</p>
              <h1>{page === "Dashboard" ? "Vision Dashboard" : page}</h1>
              <p className="rv-subtitle">
                Upload images, detect objects, and talk to your visual AI assistant.
              </p>
            </div>

            {/* <button
              className="rv-primary"
              onClick={() => fileInput.current?.click()}
            >
              ＋ Upload Image
            </button> */}

   {page !== "My Profile" && (
  <button
    className="rv-primary"
    onClick={() => fileInput.current?.click()}
  >
    ＋ Upload Image
  </button>
)}
          </div>

          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            onChange={(event) => {
              handleFiles(event.target.files);
              event.target.value = "";
            }}
          />

          {page === "Dashboard" && (
            <>
              <div className="rv-stats">
                <Stat title="Images Selected" value={selectedImages.length} note="Current session" icon="▧" />
                <Stat title="Objects Detected" value={result ? result.count : "—"} note="YOLO results" icon="◎" />
                <Stat title="AI Chat" value={messages.filter((m) => m.role === "assistant").length} note="Answers this session" icon="✧" />
                <Stat title="System Status" value={loading || chatLoading ? "Working" : "Ready"} note="FastAPI backend" icon="⌁" />
              </div>

              <div className="rv-grid">
                <section className="rv-panel">
                  <div className="rv-panel-heading">
                    <div>
                      <h3>Visual Input</h3>
                      <p>Upload one or more images to begin</p>
                    </div>
                    <span className="rv-tag">IMAGE INPUT</span>
                  </div>

                  <div
                    className="rv-dropzone"
                    onClick={() => fileInput.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) =>
                      event.key === "Enter" && fileInput.current?.click()
                    }
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      handleFiles(event.dataTransfer.files);
                    }}
                  >
                    {image ? (
                      <img className="rv-preview" src={image} alt="Uploaded preview" />
                    ) : (
                      <>
                        <span className="rv-upload-icon">⇧</span>
                        <strong>Drop images here</strong>
                        <p>or click to browse files</p>
                        <small>JPG · PNG · WEBP · Up to 20 images</small>
                      </>
                    )}
                  </div>

                  {selectedImages.length > 0 && (
                    <ImageGallery
                      items={selectedImages}
                      activeId={activeImageId}
                      onSelect={selectImage}
                      onRemove={removeImage}
                    />
                  )}
                  {file && <p className="rv-filename">Selected for actions: {file.name}</p>}

                  <div className="rv-action-row">
                    <button
                      className="rv-primary"
                      onClick={detectObjects}
                      disabled={!file || loading}
                    >
                      {loading ? "Detecting..." : "Run YOLO Detection"}
                    </button>

                    <button
                      className="rv-secondary"
                      onClick={() => setPage("AI Image Chat")}
                      disabled={!file}
                    >
                      Ask AI about image
                    </button>
                  </div>
                </section>

                <section className="rv-panel">
                  <div className="rv-panel-heading">
                    <div>
                      <h3>Talk to RoboVision</h3>
                      <p>Ask about an image or the live scene</p>
                    </div>
                    <span className="rv-tag">VOICE + VISION</span>
                  </div>

                  <div className="rv-module-list">
                    <button className="rv-module-row" onClick={() => setPage("AI Image Chat")}>
                      <span>✧</span>
                      <div>
                        <strong>AI Image Chat</strong>
                        <small>Ask follow-up questions about an uploaded image</small>
                      </div>
                      <b>→</b>
                    </button>

                    <button className="rv-module-row" onClick={() => setPage("Live Camera")}>
                      <span>◉</span>
                      <div>
                        <strong>Live Camera Conversation</strong>
                        <small>Capture a frame and ask by voice or text</small>
                      </div>
                      <b>→</b>
                    </button>

                    <button className="rv-module-row" onClick={() => setPage("Object Detection")}>
                      <span>◎</span>
                      <div>
                        <strong>Object Detection</strong>
                        <small>YOLO labels, confidence and coordinates</small>
                      </div>
                      <b>→</b>
                    </button>
                  </div>
                </section>
              </div>

              <section className="rv-panel rv-activity">
                <div className="rv-panel-heading">
                  <div>
                    <h3>Vision Results</h3>
                    <p>Object detection from the backend</p>
                  </div>
                </div>
                <DetectionResults result={result} />
              </section>
            </>
          )}

          {page === "Image Processing" && (
            <section className="rv-panel">
              <div className="rv-panel-heading">
                <div>
                  <h3>Image Processing Studio</h3>
                  <p>Browser-based visual filters</p>
                </div>
              </div>

              {!image ? (
                <button className="rv-dropzone" onClick={() => fileInput.current?.click()}>
                  ＋ Select an image
                </button>
              ) : (
                <>
                  <div className="rv-filter-row">
                    {["original", "grayscale", "contrast", "blur"].map((filterName) => (
                      <button
                        key={filterName}
                        className="rv-secondary"
                        onClick={() => {
                          const img = document.querySelector(".rv-filter-preview");
                          if (img) {
                            img.style.filter = {
                              original: "none",
                              grayscale: "grayscale(1)",
                              contrast: "contrast(1.6)",
                              blur: "blur(2px)",
                            }[filterName];
                          }
                        }}
                      >
                        {filterName[0].toUpperCase() + filterName.slice(1)}
                      </button>
                    ))}
                    <button className="rv-secondary" onClick={() => fileInput.current?.click()}>
                      Change image
                    </button>
                  </div>

                  <img className="rv-filter-preview" src={image} alt="Selected image for processing" />
                  <ImageGallery items={selectedImages} activeId={activeImageId} onSelect={selectImage} onRemove={removeImage} />
                </>
              )}

              <p className="rv-muted">
                Filters are browser previews; they do not alter the original image file.
              </p>
            </section>
          )}

          {page === "Object Detection" && (
            <section className="rv-panel">
              <div className="rv-panel-heading">
                <div>
                  <h3>AI Object Detection</h3>
                  <p>Run YOLO on the currently selected image</p>
                </div>
                <span className="rv-tag">YOLO</span>
              </div>

              {image && <img className="rv-filter-preview" src={image} alt="Selected image for detection" />}
              {selectedImages.length > 0 && (
                <ImageGallery items={selectedImages} activeId={activeImageId} onSelect={selectImage} onRemove={removeImage} />
              )}

              {!file && (
                <button className="rv-dropzone" onClick={() => fileInput.current?.click()}>
                  ＋ Upload an image to detect objects
                </button>
              )}

              <button className="rv-primary" disabled={!file || loading} onClick={detectObjects}>
                {loading ? "Detecting..." : "Run AI Object Detection"}
              </button>

              <DetectionResults result={result} />
            </section>
          )}

          {page === "AI Image Chat" && (
            <section className="rv-chat-layout rv-image-chat-layout">
              <section className="rv-panel rv-image-source-panel">
                <div className="rv-panel-heading">
                  <div>
                    <h3>Image for conversation</h3>
                    <p>Upload an image, then ask questions</p>
                  </div>
                  <span className="rv-tag">GEMINI VISION</span>
                </div>

                {image ? (
                  <>
                    <img className="rv-filter-preview" src={image} alt="Image for AI chat" />
                    <p className="rv-filename">Active image: {file?.name}</p>
                    <ImageGallery items={selectedImages} activeId={activeImageId} onSelect={selectImage} onRemove={removeImage} />
                  </>
                ) : (
                  <button className="rv-dropzone" onClick={() => fileInput.current?.click()}>
                    ＋ Upload an image
                  </button>
                )}

                <button className="rv-secondary" onClick={() => fileInput.current?.click()}>
                  Choose another image
                </button>
              </section>

              <ChatPanel
                messages={messages}
                question={question}
                setQuestion={setQuestion}
                onAsk={askVision}
                loading={chatLoading}
                error={error}
                isListening={isListening}
                language={language}
                setLanguage={setLanguage}
                conversationMode={conversationMode}
                voiceStatus={voiceStatus}
                onStartConversation={startConversation}
                onStopConversation={stopConversation}
              />
            </section>
          )}

          {page === "Live Camera" && (
            <section className="rv-chat-layout rv-live-camera-layout">
              <section className="rv-panel rv-live-camera-panel">
                <div className="rv-panel-heading">
                  <div>
                    <h3>Live Camera</h3>
                    <p>Camera preview on your device</p>
                  </div>
                  <span className="rv-tag">{cameraOn ? "CAMERA ON" : "CAMERA OFF"}</span>
                </div>

                <div className="rv-camera-frame">
                  <video ref={videoRef} autoPlay playsInline muted />
                  {!cameraOn && (
                    <div className="rv-camera-overlay">
                      <span>◉</span>
                      <strong>Camera is off</strong>
                      <small>Enable camera to see your current scene.</small>
                    </div>
                  )}
                </div>

                <div className="rv-action-row">
                  {!cameraOn ? (
                    <button className="rv-primary" onClick={startCamera}>
                      Enable Camera
                    </button>
                  ) : (
                    <button className="rv-secondary" onClick={stopCamera}>
                      Stop Camera
                    </button>
                  )}
                </div>

                {cameraError && <p className="rv-error">{cameraError}</p>}

              </section>

              <ChatPanel
                messages={messages}
                question={question}
                setQuestion={setQuestion}
                onAsk={askVision}
                loading={chatLoading}
                error={error}
                isListening={isListening}
                language={language}
                setLanguage={setLanguage}
                conversationMode={conversationMode}
                voiceStatus={voiceStatus}
                onStartConversation={startConversation}
                onStopConversation={stopConversation}
              />
            </section>
          )}

          {page === "My Profile" && (
  <section className="rv-panel rv-profile-panel">
    <div className="rv-panel-heading">
      <div>
        <h3>My Profile</h3>
        <p>Manage your RoboVision AI account</p>
      </div>

      <span className="rv-tag">USER ACCOUNT</span>
    </div>

    <div className="rv-profile-card">
      {/* <div className="rv-profile-avatar">
        {(authData?.user?.name || "User").charAt(0).toUpperCase()}
      </div> */}
      <input
  ref={profilePhotoInput}
  type="file"
  accept="image/*"
  hidden
  onChange={handleProfilePhotoChange}
/>

<button
  type="button"
  className="rv-profile-avatar"
  onClick={() => profilePhotoInput.current?.click()}
  title="Change profile photo"
>
  {profilePhoto ? (
    <img
      src={profilePhoto}
      alt="Profile"
      className="rv-profile-photo"
    />
  ) : (
    (authData?.user?.name || "User").charAt(0).toUpperCase()
  )}
</button>

      <h2>{authData?.user?.name || "Vision User"}</h2>
      <p>{authData?.user?.email || "Email not available"}</p>

      <span className="rv-profile-status">
        ● Account Active
      </span>
    </div>

    <div className="rv-profile-details">
      <h3>Account Information</h3>

      <div className="rv-profile-detail-row">
        <span>Full Name</span>
        <strong>{authData?.user?.name || "Not available"}</strong>
      </div>

      <div className="rv-profile-detail-row">
        <span>Email Address</span>
        <strong>{authData?.user?.email || "Not available"}</strong>
      </div>
    </div>

    <button
      className="rv-logout-button"
      onClick={handleLogout}
    >
      ↪ Logout
    </button>
  </section>
)}

          {page === "Detection History" && (
            <section className="rv-panel">
              <div className="rv-panel-heading">
                <div>
                  <h3>Current Session</h3>
                  <p>Persistent database history is not configured yet.</p>
                </div>
              </div>

              {result ? (
                <DetectionResults result={result} />
              ) : (
                <div className="rv-empty">No object detection results in this session yet.</div>
              )}

              {messages.length > 0 && (
                <div className={`rv-chat-messages ${messages.length === 0 ? "is-empty" : ""}`}>
                  {messages.map((message, index) => (
                    <div className={`rv-message ${message.role}`} key={index}>
                      <strong>{message.role === "user" ? "You" : "RoboVision AI"}</strong>
                      <p>{message.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {error && page !== "AI Image Chat" && page !== "Live Camera" && (
            <p className="rv-error">{error}</p>
          )}

        </section>
      </main>
    </div>
  );
}

function ChatPanel({
  messages,
  question,
  setQuestion,
  onAsk,
  loading,
  error,
  onListen,
  isListening,
  language,
 setLanguage,
 conversationMode,
 voiceStatus,
 onStartConversation,
 onStopConversation,
}) {
  return (
    <section className="rv-panel rv-chat-panel">
      <div className="rv-panel-heading">
        <div>
          <h3>Talk to RoboVision</h3>
          <p>Ask in Hindi or English</p>
        </div>
        <span className="rv-tag">AI CONVERSATION</span>
      </div>

      <div className="rv-chat-messages">
        {messages.length === 0 ? (
          <div className="rv-empty">
            <span className="rv-upload-icon">✧</span>
            <strong>Start a conversation</strong>
            {/* <p>Try: “What is on the desk?” or “Mere desk par kya rakha hai?”</p> */}
          </div>
        ) : (
          messages.map((message, index) => (
            <div
              className={`rv-message ${message.role}`}
              key={`${message.role}-${index}`}
            >
              <strong>{message.role === "user" ? "You" : "RoboVision AI"}</strong>
              <p>{message.text}</p>
            </div>
          ))
        )}

        {loading && (
          <div className="rv-message assistant">
            <strong>RoboVision AI</strong>
            <p>Analyzing the image…</p>
          </div>
        )}
      </div>

      {/* <label className="rv-field-label" htmlFor="rv-language">Voice language</label>
      <select
        id="rv-language"
        className="rv-select"
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
      >
        <option value="hi-IN">Hindi</option>
        <option value="en-IN">English (India)</option>
        <option value="en-US">English (US)</option>
      </select> */}

      
{conversationMode && (
        <p className="rv-conversation-status" role="status">
          {voiceStatus === "listening" && "Listening…"}
          {voiceStatus === "thinking" && "RoboVision is thinking…"}
          {voiceStatus === "speaking" && "RoboVision is speaking…"}
        </p>
      )}

      <div className="rv-chat-composer">
        <textarea
          className="rv-chat-input"
          rows={3}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onAsk();
            }
          }}
          placeholder="Type your question…"
        />
        <button
          type="button"
          className={`rv-chat-voice ${conversationMode ? "active" : ""}`}
          onClick={conversationMode ? onStopConversation : onStartConversation}
          aria-label={conversationMode ? "End voice conversation" : "Start voice conversation"}
          title={conversationMode ? "End conversation" : "Start conversation"}
        >
          <svg
            className={conversationMode ? "rv-voice-waveform is-active" : "rv-voice-waveform"}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              d="M3 10v4 M7 6v12 M11 3v18 M15 7v10 M19 9v6 M23 11v2"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <button
          type="button"
          className="rv-chat-send"
          onClick={onAsk}
          disabled={loading || !question.trim()}
          aria-label="Send message"
          title="Send message"
        >
          {loading ? "…" : "↑"}
        </button>
      </div>

      {error && <p className="rv-error">{error}</p>}
</section>
  );
}

function ImageGallery({ items = [], activeId, onSelect, onRemove }) {
  if (!items.length) return null;

  return (
    <div className="rv-image-gallery">
      <div className="rv-image-gallery-heading">
        <strong>Uploaded images ({items.length})</strong>
        <small>Select a thumbnail to use that image</small>
      </div>
      <div className="rv-image-gallery-grid">
        {items.map((item, index) => (
          <div
            className={`rv-image-thumb ${item.id === activeId ? "active" : ""}`}
            key={item.id}
          >
            <button
              type="button"
              className="rv-image-thumb-select"
              onClick={() => onSelect(item)}
              aria-label={`Select image ${index + 1}: ${item.file.name}`}
              title={item.file.name}
            >
              <img src={item.url} alt={item.file.name} />
              <span>{index + 1}. {item.file.name}</span>
            </button>
            <button
              type="button"
              className="rv-image-thumb-remove"
              onClick={() => onRemove(item.id)}
              aria-label={`Remove ${item.file.name}`}
              title="Remove image"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function DetectionResults({ result }) {
  if (!result) {
    return <div className="rv-empty">Detection coordinates will appear here after analysis.</div>;
  }

  if (!result.count) {
    return <div className="rv-empty">No objects detected. Try another image.</div>;
  }

  return (
    <div className="rv-results">
      <div className="rv-result-summary">
        <strong>{result.count} objects detected</strong>
        <small>{result.image_width} × {result.image_height} pixels</small>
      </div>

      {result.detections.map((item, index) => (
        <div className="rv-detection" key={`${item.label}-${index}`}>
          <div className="rv-detection-icon">◎</div>

          <div className="rv-detection-info">
            <strong>{item.label}</strong>
            <small>Confidence: {(item.confidence * 100).toFixed(1)}%</small>

            <div className="rv-confidence-track">
              <div
                className="rv-confidence-fill"
                style={{ width: `${item.confidence * 100}%` }}
              />
            </div>

            <small>
              Box: {item.box.map((number) => Number(number).toFixed(1)).join(", ")}
            </small>
          </div>
        </div>
      ))}
    </div>
  );
}

function Stat({ title, value, note, icon }) {
  return (
    <div className="rv-stat">
      <div className="rv-stat-top">
        <span>{title}</span>
        <span className="rv-stat-icon">{icon}</span>
      </div>
      <h2>{value}</h2>
      <small>{note}</small>
    </div>
  );
}

export default App;
