import express from "express";
import path from "path";
import fs from "fs";
import 'dotenv/config';
import { GoogleGenAI, Type } from "@google/genai";
import { 
  generateSchematicLocal, 
  generateContextLocal, 
  generateActivitiesLocal,
  COMPONENT_RULES 
} from "./src/lib/selfProcessingEngine";
import { parseMissionIntent } from "./src/lib/promptIntentParser";

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Shared Projects Store for URL & QR Code Sharing
const SHARED_PROJECTS_FILE = path.join(process.cwd(), ".shared_projects.json");
const sharedProjectsStore = new Map<string, any>();

function loadSharedProjectsFromDisk() {
  try {
    if (fs.existsSync(SHARED_PROJECTS_FILE)) {
      const raw = fs.readFileSync(SHARED_PROJECTS_FILE, "utf-8");
      const obj = JSON.parse(raw);
      for (const [k, v] of Object.entries(obj)) {
        sharedProjectsStore.set(k, v);
      }
    }
  } catch (err) {
    console.error("Could not load shared projects from disk:", err);
  }
}

function saveSharedProjectToDisk(id: string, data: any) {
  try {
    sharedProjectsStore.set(id, data);
    const obj = Object.fromEntries(sharedProjectsStore);
    fs.writeFileSync(SHARED_PROJECTS_FILE, JSON.stringify(obj, null, 2), "utf-8");
  } catch (err) {
    console.error("Could not save shared project to disk:", err);
  }
}

loadSharedProjectsFromDisk();

// Initialize Google GenAI with required telemetry headers
const geminiApiKey = process.env.GEMINI_API_KEY || "";
const ai = new GoogleGenAI({
  apiKey: geminiApiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({ 
    status: "ok", 
    aiAvailable: Boolean(geminiApiKey),
    mode: "hybrid-ai-and-self-processing", 
    timestamp: new Date().toISOString() 
  });
});

// Endpoint: AI-Powered Project Generation (Circuit, Code, Wiring & Simulator Setup)
app.post("/api/ai/generate-project", async (req, res) => {
  try {
    const { 
      prompt = "", 
      selectedComponentIds = [], 
      componentCounts = {}, 
      ledColors = [], 
      resistors = [], 
      componentConnectionModes = {},
      customRuleConfig = null
    } = req.body;

    if (!prompt.trim() && (!selectedComponentIds || selectedComponentIds.length === 0)) {
      return res.status(400).json({ error: "Missing project prompt or components." });
    }

    // If no Gemini API key is configured, fallback to self-processing engine gracefully
    if (!geminiApiKey) {
      const fallbackResult = generateSchematicLocal(
        selectedComponentIds.length ? selectedComponentIds : ['uno', 'led', 'resistor'],
        prompt || 'Hardware circuit experiment',
        resistors,
        componentConnectionModes,
        componentCounts,
        ledColors,
        customRuleConfig
      );
      return res.json({ 
        success: true, 
        data: fallbackResult, 
        engine: "self-processing-fallback",
        notice: "Generated with deterministic self-processing engine (API key not configured)."
      });
    }

    const availableComponentsCatalog = [
      'uno (Arduino Uno R3 microcontroller)',
      'breadboard (830-point half-size solderless breadboard)',
      'led (Standard 5mm LED, requires 220Ω series resistor)',
      'resistor (Current limiting & pull-up/pull-down: 220Ω, 330Ω, 1kΩ, 4.7kΩ, 10kΩ)',
      'push-button (Tactile momentary push button with 10kΩ pull-down/pull-up)',
      'potentiometer (10kΩ rotary analog potentiometer)',
      'ldr (Light Dependent Resistor / Photoresistor with 10kΩ divider)',
      'ds18b20 (Waterproof digital temperature probe, requires 4.7kΩ pull-up to 5V on DATA pin)',
      'dht11 (Digital humidity and temperature sensor)',
      'ultrasonic (HC-SR04 sonar sensor with Trig and Echo pins)',
      'pir-sensor (HC-SR501 passive infrared motion detector)',
      'gas-sensor (MQ-2 smoke and combustible gas sensor)',
      'water-level (Analog conductive water depth sensor)',
      'soil-moisture (Capacitive or resistive soil moisture sensor)',
      'ir-sensor (Infrared proximity obstacle sensor)',
      'servo-motor (SG90 9g micro servomotor 0-180 degrees via PWM)',
      'dc-motor (DC hobby motor via motor driver or transistor)',
      'motor-driver (L298N dual H-bridge motor driver)',
      'relay (5V optocoupler relay module for AC/high-voltage load switching)',
      'buzzer (Active piezo buzzer alarm 5V)',
      'speaker (8-ohm mini magnetic speaker for tone audio)',
      'lcd-i2c (16x2 character LCD with PCF8574 I2C backpack via SDA=A4, SCL=A5)',
      'laser (KY-008 650nm 5mW red laser diode transmitter)',
      'joystick (Dual-axis analog XY thumb joystick with tactile select button)',
      'mpu6050 (6-axis accelerometer & gyroscope I2C sensor via A4/A5)'
    ];

    const systemPrompt = `You are a world-class embedded systems engineer and STEAM electronics educator.
Analyze the user's project purpose/prompt and hardware requirements to produce a complete, safe, and fully functional Arduino Uno circuit project.

CRITICAL ACCURACY GUIDELINES FOR HARDWARE, VALUES & CONDITIONS:
1. Exact Components: Carefully examine the user's prompt. If the user mentions or implies specific hardware (e.g. ultrasonic distance sensor, buzzer, servo motor, relay, LDR light sensor, temperature sensor, push button, PIR motion sensor, LEDs with specific colors), you MUST include all of them in 'suggestedComponentIds' and configure pin connections for all of them. Always include 'uno'.
2. Exact Numerical Values & Units: If the user specified ANY numerical values (e.g. "15cm", "25cm", "32°C", "300 lux", "90 degrees", "45 ppm", "2 seconds"), your generated Arduino C++ code and your 'extractedRuleConfig' MUST USE THAT EXACT NUMBER in the if/else condition and threshold variables. NEVER replace the user's number with a generic default.
3. Exact Comparison Operators: Strictly follow the requested direction:
   - "less than", "below", "closer than", "under" -> '<' or '<='
   - "greater than", "above", "exceeds", "farther than", "hotter than" -> '>' or '>='
   - "between X and Y" -> 'between'
   - "when pressed" -> 'pressed' or '=='
4. Code Quality: Write robust, complete, non-blocking Arduino C++ code with descriptive variable names, Serial Monitor telemetry at 9600 baud, setup() pinModes, and clean loop() logic directly executing the user's conditions.
5. Breadboard & Guides: Provide clean physical wiring instructions.

Return a valid JSON object matching the requested schema.`;

    const userContent = `User Project Purpose / Mission:
"${prompt}"

Currently selected components in workspace (if any):
${JSON.stringify(selectedComponentIds)}

Current component counts:
${JSON.stringify(componentCounts)}

Requested LED colors:
${JSON.stringify(ledColors)}

Catalog of available components:
${availableComponentsCatalog.join('\n')}

Generate the full project JSON.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: userContent,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectName: { type: Type.STRING, description: "Catchy, professional STEAM project title" },
            intent: { type: Type.STRING, description: "Refined 1-2 sentence purpose of the project" },
            suggestedComponentIds: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING },
              description: "Array of component IDs needed (e.g. ['uno', 'ultrasonic', 'buzzer', 'led', 'resistor'])"
            },
            componentCounts: {
              type: Type.OBJECT,
              description: "Counts for each component (e.g. {'led': 2, 'resistor': 2})"
            },
            ledColors: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Colors for LEDs (e.g. ['Red', 'Green'])"
            },
            resistors: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  value: { type: Type.STRING },
                  label: { type: Type.STRING }
                },
                required: ["id", "value"]
              }
            },
            code: { type: Type.STRING, description: "Complete, production-ready Arduino C++ sketch" },
            codeExplanation: { type: Type.STRING, description: "Clear pedagogical breakdown of setup, sensor acquisition, and actuator control logic" },
            breadboardGuide: { type: Type.STRING, description: "Step-by-step breadboard power rail and tie-point placement instructions" },
            connections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  compId: { type: Type.STRING },
                  compPin: { type: Type.STRING },
                  arduinoPin: { type: Type.STRING },
                  connectionMode: { type: Type.STRING },
                  breadboardCoords: { type: Type.STRING }
                },
                required: ["compId", "compPin", "arduinoPin"]
              }
            },
            wires: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  count: { type: Type.NUMBER },
                  reason: { type: Type.STRING }
                },
                required: ["type", "count", "reason"]
              }
            },
            sequentialGuides: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  componentId: { type: Type.STRING },
                  componentName: { type: Type.STRING },
                  location: { type: Type.STRING },
                  locationDetails: { type: Type.STRING },
                  overview: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        stepNumber: { type: Type.NUMBER },
                        instruction: { type: Type.STRING },
                        fromPoint: { type: Type.STRING },
                        toPoint: { type: Type.STRING },
                        wireType: { type: Type.STRING },
                        details: { type: Type.STRING },
                        completed: { type: Type.BOOLEAN }
                      },
                      required: ["id", "stepNumber", "instruction", "fromPoint", "toPoint"]
                    }
                  }
                },
                required: ["componentId", "componentName", "location", "overview", "steps"]
              }
            },
            simulationHints: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                triggerCondition: { type: Type.STRING },
                recommendedTestRange: { type: Type.STRING }
              }
            },
            extractedRuleConfig: {
              type: Type.OBJECT,
              description: "Structured action mappings with exact sensor, comparison operator (<, >, between, etc.), exact threshold value, and actions (e.g. buzzer tone, LED on/off, servo angle)",
              properties: {
                mode: { type: Type.STRING },
                actionMappings: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      name: { type: Type.STRING },
                      enabled: { type: Type.BOOLEAN },
                      sensorId: { type: Type.STRING },
                      operator: { type: Type.STRING },
                      threshold1: { type: Type.NUMBER },
                      threshold2: { type: Type.NUMBER },
                      thenActions: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            targetCompId: { type: Type.STRING },
                            actionType: { type: Type.STRING },
                            paramValue: { type: Type.NUMBER }
                          },
                          required: ["targetCompId", "actionType"]
                        }
                      },
                      elseActions: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            targetCompId: { type: Type.STRING },
                            actionType: { type: Type.STRING },
                            paramValue: { type: Type.NUMBER }
                          },
                          required: ["targetCompId", "actionType"]
                        }
                      }
                    },
                    required: ["sensorId", "operator", "threshold1", "thenActions"]
                  }
                }
              }
            }
          },
          required: ["projectName", "intent", "suggestedComponentIds", "code", "connections", "wires"]
        }
      }
    });

    const rawText = response.text || "{}";
    const parsed = JSON.parse(rawText);

    // Run deterministic mission parser on prompt to ensure 100% accurate baseline
    const parsedMission = parseMissionIntent(prompt || parsed.intent || '');

    // Ensure components list contains all necessary parts
    const unifiedComponents = Array.from(new Set([
      ...(parsed.suggestedComponentIds || []),
      ...(parsedMission.componentIds || []),
      ...selectedComponentIds
    ]));

    // Resolve accurate ruleConfig: prefer parsed.extractedRuleConfig if well formed, else parsedMission.ruleConfig
    const finalRuleConfig = (parsed.extractedRuleConfig && parsed.extractedRuleConfig.actionMappings && parsed.extractedRuleConfig.actionMappings.length > 0)
      ? {
          mode: 'action_mappings',
          actionMappings: parsed.extractedRuleConfig.actionMappings,
          rangeTable: parsedMission.ruleConfig.rangeTable,
          rules: []
        }
      : (customRuleConfig || parsedMission.ruleConfig);

    // Merge with local fallback for any missing fields to guarantee stability
    const localFallback = generateSchematicLocal(
      unifiedComponents,
      parsed.intent || prompt,
      parsed.resistors || resistors,
      componentConnectionModes,
      parsed.componentCounts || componentCounts,
      parsed.ledColors || ledColors,
      finalRuleConfig
    );

    const mergedResult = {
      connections: parsed.connections && parsed.connections.length ? parsed.connections : localFallback.connections,
      code: parsed.code || localFallback.code,
      wires: parsed.wires && parsed.wires.length ? parsed.wires : localFallback.wires,
      breadboardGuide: parsed.breadboardGuide || localFallback.breadboardGuide,
      codeExplanation: parsed.codeExplanation || localFallback.codeExplanation,
      sequentialGuides: parsed.sequentialGuides && parsed.sequentialGuides.length ? parsed.sequentialGuides : localFallback.sequentialGuides,
      projectName: parsed.projectName || "AI STEAM Circuit Project",
      suggestedComponentIds: unifiedComponents,
      componentCounts: parsed.componentCounts || parsedMission.componentCounts || componentCounts,
      ledColors: parsed.ledColors || parsedMission.ledColors || ledColors,
      resistors: parsed.resistors || resistors,
      simulationHints: parsed.simulationHints || null,
      ruleConfig: finalRuleConfig,
      parsedMission: {
        conditionSummary: parsedMission.primaryConditionSummary,
        actionSummary: parsedMission.primaryActionSummary
      }
    };

    return res.json({ 
      success: true, 
      data: mergedResult, 
      engine: "gemini-ai",
      model: "gemini-3.8-flash"
    });

  } catch (error: any) {
    console.error("AI Project Generation Error (falling back to local engine):", error);
    try {
      const { selectedComponentIds = [], prompt = "", resistors = [] } = req.body;
      const fallback = generateSchematicLocal(
        selectedComponentIds.length ? selectedComponentIds : ['uno', 'led', 'resistor'],
        prompt || 'Arduino Circuit',
        resistors
      );
      return res.json({ 
        success: true, 
        data: fallback, 
        engine: "self-processing-fallback",
        error: error?.message 
      });
    } catch (fallbackError: any) {
      return res.status(500).json({ error: fallbackError?.message || "Failed to generate project." });
    }
  }
});

// Endpoint: AI-Powered Context Engine (Analogies, Real-World Systems, Science)
app.post("/api/ai/generate-context", async (req, res) => {
  try {
    const { topic = "", currentProject = null } = req.body;

    if (!topic.trim() && !currentProject) {
      return res.status(400).json({ error: "Missing topic or project context." });
    }

    if (!geminiApiKey) {
      const localContext = generateContextLocal(topic, currentProject);
      return res.json({ success: true, data: localContext, engine: "self-processing" });
    }

    const promptText = `Provide deep, engaging STEAM educational context for:
Topic / Hardware: "${topic || currentProject?.intent || 'Arduino physical computing'}"
Components involved: ${JSON.stringify(currentProject?.selectedComponentIds || [])}

Provide:
1. Analogy: An intuitive, memorable analogy comparing this electronic mechanism to biology, nature, or everyday life.
2. Application: Concrete real-world industrial, aerospace, automotive, or medical applications where engineers use this exact sensor/actuator logic.
3. Science: The fundamental physics, chemistry, or mathematics (e.g. Ohm's law, speed of sound, Doppler, PID, piezoelectricity).
4. CareerLink: Exciting real-world STEAM careers utilizing these skills (e.g. Mechatronics Engineer, Biomedical Device Designer).
5. DiscussionQuestions: 2 thought-provoking questions for students to debate or investigate.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: promptText,
      config: {
        systemInstruction: "You are a master science communicator and STEAM university professor. Explain physical computing and electronics with vivid, accurate analogies and industrial applications.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            analogy: { type: Type.STRING },
            application: { type: Type.STRING },
            science: { type: Type.STRING },
            careerLink: { type: Type.STRING },
            discussionQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ["analogy", "application", "science"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    return res.json({ success: true, data: parsed, engine: "gemini-ai" });
  } catch (error: any) {
    console.error("AI Context Generation Error:", error);
    const localData = generateContextLocal(req.body.topic || "", req.body.currentProject);
    return res.json({ success: true, data: localData, engine: "self-processing-fallback" });
  }
});

// Endpoint: AI-Powered Level-Up Activities (Tinkerer, Engineer, Inventor + Troubleshooting)
app.post("/api/ai/generate-activities", async (req, res) => {
  try {
    const { currentProject = null, customFocus = "" } = req.body;

    if (!geminiApiKey) {
      const localActivities = generateActivitiesLocal(currentProject);
      return res.json({ success: true, activities: localActivities, engine: "self-processing" });
    }

    const compIds = currentProject?.selectedComponentIds || [];
    const intent = currentProject?.intent || "Physical Computing Lab";

    const promptText = `Generate customized STEAM Level-Up extension activities and debugging challenges for:
Project Goal: "${intent}"
Hardware: ${JSON.stringify(compIds)}
Custom Focus: "${customFocus}"

Format as rich, motivating Markdown with:
1. Tier 1: Tinkerer Challenge (5-10 minutes, quick parameter/timing tweak)
2. Tier 2: Engineer Challenge (15-20 minutes, algorithmic upgrade or secondary sensor/actuator condition)
3. Tier 3: Inventor Challenge (Open-ended creative prototype to solve a real human or environmental problem)
4. 🐛 Hardware Debugging Scenario: An intentional common beginner mistake (e.g. backward diode, missing pull-up resistor, floating analog pin) and how to diagnose it with a multimeter or Serial Monitor.
5. 📊 Assessment Rubric: 3 clear evaluation points for mastery.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: promptText,
      config: {
        systemInstruction: "You are an expert STEAM curriculum director creating hands-on maker education challenges with clear tiers and debugging labs."
      }
    });

    const markdownOutput = response.text || generateActivitiesLocal(currentProject);
    return res.json({ success: true, activities: markdownOutput, engine: "gemini-ai" });
  } catch (error: any) {
    console.error("AI Activities Error:", error);
    const local = generateActivitiesLocal(req.body.currentProject);
    return res.json({ success: true, activities: local, engine: "self-processing-fallback" });
  }
});

// Endpoint: Explain Arduino Code with AI
app.post("/api/explain-code", async (req, res) => {
  const { code = "", intent = "", mode = "ai" } = req.body || {};

  try {
    if (!code.trim()) {
      return res.status(400).json({ error: "Missing code to explain." });
    }

    if (mode === "self-processing" || !geminiApiKey) {
      const explanation = `### Self-Processing Analysis\n- **Objective**: Configured to achieve: "${intent}".\n- **Setup Phase**: Configures pin directions (INPUT/OUTPUT) and initializes communication buses.\n- **Execution Loop**: Continuously samples connected hardware sensors, tests operational thresholds, and commands actuators without external latency.`;
      return res.json({ success: true, explanation, engine: "self-processing" });
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: `Explain this Arduino C++ sketch in clear pedagogical terms for STEAM students:
Mission: "${intent}"
Code:
\`\`\`cpp
${code}
\`\`\`
Highlight:
1. Hardware pin assignments & setup()
2. Loop execution frequency & timing (delays / millis)
3. Sensor readings & condition thresholds
4. Common physical pitfalls (power dips, ground loops, floating pins)`
    });

    return res.json({ 
      success: true, 
      explanation: response.text || "Code analysis completed.", 
      engine: "gemini-ai" 
    });
  } catch (error: any) {
    console.error("Error in /api/explain-code:", error);
    return res.json({ 
      success: true, 
      explanation: `### Code Overview\nThis Arduino sketch executes setup initialization and loop polling to control your components according to "${intent}".`, 
      engine: "self-processing-fallback" 
    });
  }
});

// Endpoint: Save a project snapshot to generate a shareable short URL and QR code target
app.post("/api/share-project", (req, res) => {
  try {
    const { project, studentName, studentNotes, ruleConfig, encodedPayload } = req.body;
    if (!project || (!project.intent && (!project.selectedComponentIds || project.selectedComponentIds.length === 0))) {
      return res.status(400).json({ error: "Invalid project payload" });
    }

    // Generate unique short alphanumeric share ID (e.g. s_7x2m9a)
    const randomChars = Math.random().toString(36).substring(2, 8) + Math.random().toString(36).substring(2, 4);
    const shareId = `s_${randomChars}`;

    const record = {
      shareId,
      project,
      studentName: studentName || "STEAM Student",
      studentNotes: studentNotes || "",
      ruleConfig: ruleConfig || null,
      encodedPayload: encodedPayload || null,
      createdAt: new Date().toISOString()
    };

    saveSharedProjectToDisk(shareId, record);

    return res.json({
      success: true,
      shareId,
      shareUrl: `/?p=${shareId}`
    });
  } catch (err: any) {
    console.error("Error in /api/share-project:", err);
    return res.status(500).json({ error: "Failed to create share link" });
  }
});

// Endpoint: Retrieve a shared project by share ID
app.get("/api/share-project/:shareId", (req, res) => {
  try {
    const { shareId } = req.params;
    const record = sharedProjectsStore.get(shareId);
    if (!record) {
      return res.status(404).json({ error: "Shared project not found or expired" });
    }
    return res.json(record);
  } catch (err: any) {
    console.error("Error retrieving shared project:", err);
    return res.status(500).json({ error: "Failed to retrieve shared project" });
  }
});

// Vite Middleware for Development / Static serving for Production
async function setupViteOrStatic() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT} [AI Assistant + Self-Processing Engine]`);
  });
}

setupViteOrStatic();

