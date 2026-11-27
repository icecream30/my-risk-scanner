const API_KEY = CONFIG.API_KEY; 

document.getElementById("scanBtn").addEventListener("click", async () => {
  const loader = document.getElementById("loader");
  const resultDiv = document.getElementById("result");
  const badge = document.getElementById("riskBadge");
  const list = document.getElementById("findingsList");

  loader.classList.remove("hidden");
  resultDiv.classList.add("hidden");
  list.innerHTML = "";

  try {
    // 1. Get the active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // 2. Extract visible text from the webpage
    const injectionResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => document.body.innerText.slice(0, 12000)
    });

    const pageText = injectionResults[0].result;

    // 3. Send text to Gemini API
    const prompt = `
      Analyze the following webpage text for consumer dark patterns, hidden auto-renewals, 
      hard-to-cancel subscriptions, pre-selected add-ons, or deceptive pricing.
      Respond ONLY in valid JSON with this exact format:
      {
        "riskLevel": "HIGH" | "MEDIUM" | "LOW",
        "findings": ["short bullet point 1", "short bullet point 2"]
      }
      If no traps are found, set riskLevel to "LOW" and include 1 reassuring point.
      
      Webpage Text:
      ${pageText}
    `;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      }
    );

    const data = await response.json();

    // Check if Google API returned an error (e.g., invalid key)
    if (!response.ok) {
      throw new Error(data.error?.message || "API request failed");
    }

    const rawText = data.candidates[0].content.parts[0].text;
    const analysis = JSON.parse(rawText);

    // 4. Render results in the popup
    badge.textContent = `RISK LEVEL: ${analysis.riskLevel}`;
    badge.className = "badge";
    
    if (analysis.riskLevel === "HIGH") badge.classList.add("risk-high");
    else if (analysis.riskLevel === "MEDIUM") badge.classList.add("risk-medium");
    else badge.classList.add("risk-low");

    analysis.findings.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      list.appendChild(li);
    });

    resultDiv.classList.remove("hidden");
  } catch (error) {
    console.error("Scanner Error:", error);
    badge.textContent = "ERROR";
    badge.className = "badge risk-high";
    const li = document.createElement("li");
    li.textContent = error.message; // Shows the exact reason in the popup
    list.appendChild(li);
    resultDiv.classList.remove("hidden");
  } finally {
    loader.classList.add("hidden");
  }
});
