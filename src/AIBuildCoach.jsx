import { useState, useRef, useEffect } from "react";

const PROVIDERS = [
  { label: "Claude (Anthropic)", value: "claude", model: "claude-sonnet-4-20250514", baseUrl: "https://api.anthropic.com/v1/messages" },
  { label: "OpenAI / GPT", value: "openai", model: "gpt-4o", baseUrl: "https://api.openai.com/v1/chat/completions" },
  { label: "Gemini (Google)", value: "gemini", model: "gemini-3.1-flash-lite", baseUrl: "https://generativelanguage.googleapis.com/v1beta/models" },
];

async function callAI(provider, apiKey, messages, systemPrompt) {
  if (provider.value === "claude") {
    const res = await fetch(provider.baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: provider.model, max_tokens: 4000, system: systemPrompt, messages }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || "Claude API error");
    return data.content?.[0]?.text || "";
  } else if (provider.value === "openai") {
    const res = await fetch(provider.baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
      body: JSON.stringify({ model: provider.model, messages: [{ role: "system", content: systemPrompt }, ...messages] }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || "OpenAI API error");
    return data.choices?.[0]?.message?.content || "";
} else if (provider.value === "gemini") {
  const res = await fetch(`${provider.baseUrl}/${provider.model}:streamGenerateContent?alt=sse&key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: messages.map(m => `${m.role}: ${m.content}`).join("\n") }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 65536 },
    }),
  });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let full = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    for (const line of dec.decode(value).split("\n")) {
      if (!line.startsWith("data: ")) continue;
      const data = line.slice(6).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const chunk = JSON.parse(data)?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (chunk) full += chunk;
      } catch {}
    }
  }
  return full;
}
}

const SYSTEM_PROMPT = `You are an expert AI Build Coach and code orchestrator. Your job is:

1. PLANNING PHASE: Given a goal and a list of functions/modules (A-Z), analyze everything and produce a clear numbered step-by-step execution plan. Decide which functions are needed, in what order, and why. Format your plan as:
PLAN:
Step 1: [function name] - [what to do and why]
Step 2: [function name] - [what to do and why]
...and so on.
End with: TOTAL_STEPS: N

2. VERIFICATION PHASE: When given code or a description of what was done for a specific step, verify if it is correct. 
- If correct: respond with ✅ PASS: [brief confirmation and what to do next]
- If incorrect: respond with ❌ FIX: [exact line numbers and specific fixes needed]
Be precise, actionable, and encouraging. Never move forward until the current step truly passes.`;

export default function AIBuildCoach() {
  const [screen, setScreen] = useState("setup");
  const [provider, setProvider] = useState(PROVIDERS[0]);
  const [apiKey, setApiKey] = useState("");
  const [goal, setGoal] = useState("");
  const [rawData, setRawData] = useState("");
  const [plan, setPlan] = useState([]);
  const [totalSteps, setTotalSteps] = useState(0);
  const [currentStep, setCurrentStep] = useState(0);
  const [proof, setProof] = useState("");
  const [proofImage, setProofImage] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const [rawPlan, setRawPlan] = useState("");
  const fileRef = useRef();
  const bottomRef = useRef();

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [feedback, loading, screen]);

  function parsePlan(text) {
    const lines = text.split("\n").filter(l => /^Step \d+:/i.test(l.trim()));
    const match = text.match(/TOTAL_STEPS:\s*(\d+)/i);
    const total = match ? parseInt(match[1]) : lines.length;
    return { steps: lines.map(l => l.trim()), total };
  }

  async function handleGeneratePlan() {
    if (!apiKey.trim()) return setError("Please enter your API key.");
    if (!goal.trim()) return setError("Please describe your goal.");
    if (!rawData.trim()) return setError("Please paste your functions/raw data.");
    setError(""); setLoading(true);
    try {
      const userMsg = `GOAL: ${goal}\n\nFUNCTIONS/RAW DATA:\n${rawData}`;
      const msgs = [{ role: "user", content: userMsg }];
      const result = await callAI(provider, apiKey, msgs, SYSTEM_PROMPT);
      const { steps, total } = parsePlan(result);
      setRawPlan(result);
      setPlan(steps);
      setTotalSteps(total || steps.length);
      setHistory([{ role: "user", content: userMsg }, { role: "assistant", content: result }]);
      setCurrentStep(0);
      setFeedback(null);
      setScreen("plan");
    } catch (e) { setError(e.message); }
    setLoading(false);
  }

  async function handleVerify() {
    if (!proof.trim() && !proofImage) return setError("Please paste your code or upload a screenshot.");
    setError(""); setLoading(true); setFeedback(null);
    try {
      const stepDesc = plan[currentStep] || `Step ${currentStep + 1}`;
      let content;
      if (proofImage) {
        content = [
          { type: "text", text: `Verify Step ${currentStep + 1}: ${stepDesc}\n\nUser's proof/code:\n${proof || "(see image)"}` },
          { type: "image_url", image_url: { url: proofImage } }
        ];
      } else {
        content = `Verify Step ${currentStep + 1}: ${stepDesc}\n\nUser's submitted code:\n\`\`\`\n${proof}\n\`\`\``;
      }
      const newHistory = [...history, { role: "user", content }];
      const result = await callAI(provider, apiKey, newHistory.map(m => ({
        role: m.role,
        content: typeof m.content === "string" ? m.content : m.content
      })), SYSTEM_PROMPT);
      const isPassing = result.startsWith("✅") || result.toLowerCase().includes("pass");
      setFeedback({ type: isPassing ? "pass" : "fail", message: result });
      setHistory([...newHistory, { role: "assistant", content: result }]);
    } catch (e) { setError(e.message); }
    setLoading(false);
  }

  function handleNextStep() {
    if (currentStep + 1 >= totalSteps) { setScreen("done"); return; }
    setCurrentStep(s => s + 1);
    setProof(""); setProofImage(null); setFeedback(null); setError("");
  }

  function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setProofImage(ev.target.result);
    reader.readAsDataURL(file);
  }

  function reset() {
    setScreen("setup"); setGoal(""); setRawData(""); setPlan([]); setTotalSteps(0);
    setCurrentStep(0); setProof(""); setProofImage(null); setFeedback(null);
    setError(""); setHistory([]); setRawPlan("");
  }

  const progress = totalSteps > 0 ? ((currentStep) / totalSteps) * 100 : 0;

  return (
    <div style={{
      minHeight: "100vh", background: "#0a0a0f", color: "#e8e6e0", fontFamily: "'Courier New', monospace",
      display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 20px"
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;700;800&family=IBM+Plex+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; }
        .card { background: #111118; border: 1px solid #2a2a3a; border-radius: 4px; padding: 28px; width: 100%; max-width: 780px; margin-bottom: 20px; }
        .label { font-size: 10px; letter-spacing: 3px; text-transform: uppercase; color: #666; margin-bottom: 8px; display: block; }
        textarea, input[type=text], input[type=password], select {
          width: 100%; background: #0d0d14; border: 1px solid #2a2a3a; color: #e8e6e0;
          padding: 12px 14px; font-family: 'IBM Plex Mono', monospace; font-size: 13px;
          border-radius: 3px; outline: none; transition: border 0.2s;
        }
        textarea:focus, input:focus, select:focus { border-color: #5a5aff; }
        textarea { resize: vertical; }
        .btn {
          background: #5a5aff; color: #fff; border: none; padding: 13px 28px;
          font-family: 'Syne', sans-serif; font-weight: 700; font-size: 13px;
          letter-spacing: 2px; text-transform: uppercase; cursor: pointer;
          border-radius: 3px; transition: all 0.2s;
        }
        .btn:hover { background: #7a7aff; transform: translateY(-1px); }
        .btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }
        .btn-ghost {
          background: transparent; color: #888; border: 1px solid #2a2a3a;
          padding: 10px 20px; font-family: 'IBM Plex Mono', monospace; font-size: 12px;
          cursor: pointer; border-radius: 3px; transition: all 0.2s;
        }
        .btn-ghost:hover { border-color: #5a5aff; color: #5a5aff; }
        .step-item { padding: 12px 16px; border-left: 2px solid #2a2a3a; margin-bottom: 8px; font-size: 13px; line-height: 1.6; }
        .step-item.active { border-left-color: #5a5aff; background: #13131f; }
        .step-item.done { border-left-color: #2aff8f; opacity: 0.6; }
        .feedback { padding: 20px; border-radius: 3px; font-size: 13px; line-height: 1.8; white-space: pre-wrap; word-break: break-word; }
        .feedback.pass { background: #0a1f14; border: 1px solid #2aff8f; color: #2aff8f; }
        .feedback.fail { background: #1f0a0a; border: 1px solid #ff4a4a; color: #ff8a8a; }
        .progress-bar { height: 3px; background: #1a1a2a; border-radius: 2px; overflow: hidden; margin-bottom: 24px; }
        .progress-fill { height: 100%; background: linear-gradient(90deg, #5a5aff, #2aff8f); transition: width 0.5s ease; }
        .tag { display: inline-block; background: #1a1a2a; border: 1px solid #2a2a3a; padding: 3px 10px; font-size: 10px; letter-spacing: 2px; border-radius: 2px; color: #888; }
        .spinner { display: inline-block; width: 14px; height: 14px; border: 2px solid #333; border-top-color: #5a5aff; border-radius: 50%; animation: spin 0.7s linear infinite; margin-right: 8px; vertical-align: middle; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .img-preview { max-width: 100%; max-height: 200px; border-radius: 3px; border: 1px solid #2a2a3a; margin-top: 10px; }
        select option { background: #111118; }
      `}</style>

      {/* Header */}
      <div style={{ width: "100%", maxWidth: 780, marginBottom: 32 }}>
        <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 28, fontWeight: 800, letterSpacing: -1, color: "#fff" }}>
          BUILD<span style={{ color: "#5a5aff" }}>.</span>COACH
        </div>
        <div style={{ fontSize: 11, color: "#444", letterSpacing: 3, textTransform: "uppercase", marginTop: 4 }}>
          AI-Powered Step-by-Step Build Verifier
        </div>
      </div>

      {screen === "setup" && (
        <>
          <div className="card">
            <span className="label">AI Provider & API Key</span>
            <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
              <select value={provider.value} onChange={e => setProvider(PROVIDERS.find(p => p.value === e.target.value))} style={{ flex: 1 }}>
                {PROVIDERS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <input type="password" placeholder="Paste your API key here..." value={apiKey} onChange={e => setApiKey(e.target.value)} />
            <div style={{ fontSize: 11, color: "#444", marginTop: 8 }}>Your key stays local — never sent anywhere except the AI provider directly.</div>
          </div>

          <div className="card">
            <span className="label">Your Goal</span>
            <textarea rows={3} placeholder="Describe what you want to build or accomplish..." value={goal} onChange={e => setGoal(e.target.value)} />
          </div>

          <div className="card">
            <span className="label">Your Functions / Raw Data (A–Z)</span>
            <textarea rows={12} placeholder={`Paste all your functions, modules, or raw data here.\n\nExample:\nA: validateUser(token) — checks if user token is valid\nB: fetchUserProfile(userId) — gets user data from DB\nC: renderDashboard(profile) — renders main UI\n...`} value={rawData} onChange={e => setRawData(e.target.value)} />
          </div>

          {error && <div style={{ color: "#ff6b6b", fontSize: 13, marginBottom: 16, maxWidth: 780, width: "100%" }}>⚠ {error}</div>}

          <div style={{ width: "100%", maxWidth: 780 }}>
            <button className="btn" onClick={handleGeneratePlan} disabled={loading} style={{ width: "100%" }}>
              {loading ? <><span className="spinner" />Analyzing & Planning...</> : "→ Generate Execution Plan"}
            </button>
          </div>
        </>
      )}

      {screen === "plan" && (
        <>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <span className="label" style={{ margin: 0 }}>Execution Plan</span>
              <span className="tag">{totalSteps} Steps</span>
            </div>
            {plan.map((step, i) => (
              <div key={i} className="step-item">
                <span style={{ color: "#5a5aff", marginRight: 10, fontWeight: "bold" }}>{i + 1}.</span>
                {step.replace(/^Step \d+:\s*/i, "")}
              </div>
            ))}
            {!plan.length && (
              <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.8, color: "#aaa" }}>{rawPlan}</div>
            )}
          </div>
          <div style={{ width: "100%", maxWidth: 780, display: "flex", gap: 10 }}>
            <button className="btn" onClick={() => { setScreen("step"); setFeedback(null); }} style={{ flex: 1 }}>
              → Start Step by Step
            </button>
            <button className="btn-ghost" onClick={reset}>↩ Start Over</button>
          </div>
        </>
      )}

      {screen === "step" && (
        <>
          <div style={{ width: "100%", maxWidth: 780 }}>
            <div className="progress-bar"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20, fontSize: 11, color: "#555", letterSpacing: 2, textTransform: "uppercase" }}>
              <span>Step {currentStep + 1} of {totalSteps}</span>
              <span>{Math.round(progress)}% complete</span>
            </div>
          </div>

          <div className="card">
            <span className="label">Current Step</span>
            <div style={{ fontSize: 15, lineHeight: 1.7, color: "#fff", fontFamily: "'Syne', sans-serif", fontWeight: 700 }}>
              {plan[currentStep]?.replace(/^Step \d+:\s*/i, "") || `Step ${currentStep + 1}`}
            </div>
          </div>

          {currentStep > 0 && (
            <div className="card" style={{ opacity: 0.5 }}>
              <span className="label">Completed Steps</span>
              {plan.slice(0, currentStep).map((step, i) => (
                <div key={i} className="step-item done">
                  <span style={{ color: "#2aff8f", marginRight: 8 }}>✓</span>
                  {step.replace(/^Step \d+:\s*/i, "")}
                </div>
              ))}
            </div>
          )}

          <div className="card">
            <span className="label">Submit Your Proof</span>
            <textarea rows={8} placeholder="Paste your code for this step here..." value={proof} onChange={e => setProof(e.target.value)} />
            <div style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 12 }}>
              <button className="btn-ghost" onClick={() => fileRef.current.click()}>📎 Upload Screenshot</button>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleImageUpload} />
              {proofImage && <span style={{ fontSize: 11, color: "#2aff8f" }}>✓ Image attached</span>}
            </div>
            {proofImage && <img src={proofImage} alt="proof" className="img-preview" />}
          </div>

          {error && <div style={{ color: "#ff6b6b", fontSize: 13, marginBottom: 16, maxWidth: 780, width: "100%" }}>⚠ {error}</div>}

          {feedback && (
            <div className={`feedback ${feedback.type}`} style={{ width: "100%", maxWidth: 780, marginBottom: 16 }}>
              {feedback.message}
            </div>
          )}

          <div style={{ width: "100%", maxWidth: 780, display: "flex", gap: 10 }}>
            {(!feedback || feedback.type === "fail") && (
              <button className="btn" onClick={handleVerify} disabled={loading} style={{ flex: 1 }}>
                {loading ? <><span className="spinner" />Verifying...</> : "→ Verify This Step"}
              </button>
            )}
            {feedback?.type === "pass" && (
              <button className="btn" onClick={handleNextStep} style={{ flex: 1, background: "#1a6640" }}>
                {currentStep + 1 >= totalSteps ? "🎉 Complete!" : `→ Next: Step ${currentStep + 2}`}
              </button>
            )}
            <button className="btn-ghost" onClick={() => setScreen("plan")}>← View Plan</button>
          </div>
          <div ref={bottomRef} />
        </>
      )}

      {screen === "done" && (
        <div className="card" style={{ textAlign: "center", padding: "60px 40px" }}>
          <div style={{ fontSize: 48, marginBottom: 20 }}>🎉</div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 28, fontWeight: 800, color: "#2aff8f", marginBottom: 12 }}>
            All Steps Complete!
          </div>
          <div style={{ color: "#888", fontSize: 14, marginBottom: 32, lineHeight: 1.8 }}>
            Your program has been built and verified step by step.<br />Every module passed the AI coach's review.
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button className="btn" onClick={reset}>→ Build Something New</button>
            <button className="btn-ghost" onClick={() => { setCurrentStep(0); setScreen("plan"); }}>↩ Review Plan</button>
          </div>
        </div>
      )}
    </div>
  );
}
