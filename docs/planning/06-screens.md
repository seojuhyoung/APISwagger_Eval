# 06-screens.md — Screen Specifications & UI Details

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05  
**화면 수**: 1 (One-page Wizard, 4 sections)  
**대상**: Frontend-specialist

---

## 1. One-page Wizard 개요 (Material 3 Design)

### 1.1 디자인 철학 (2026-05-09 업데이트)

```
┌─────────────────────────────────────────────────────────────┐
│ AppBar (h-16, bg-zinc-900, fixed z-50)                     │
│  ├─ Hamburger + Logo chip + Title                          │
│  ├─ Step context (Intake/Config/Run/Results)              │
│  └─ Help button                                            │
├─────────────────────────────────────────────────────────────┤
│ ┌──────────────┐  ┌───────────────────────────────────┐    │
│ │ Side Nav     │  │ main (ml-64 pt-20 max-w-6xl)     │    │
│ │ w-64 ↔ w-16  │  │                                   │    │
│ │ fixed top-16 │  │ [Section 1: Spec Intake]         │    │
│ │              │  │  ├─ DropZone (drag files)        │    │
│ │ 4 Steps:     │  │  ├─ Or PasteArea (monaco)        │    │
│ │ ├─ FileUp    │  │  ├─ SpecSummaryCard              │    │
│ │ ├─ Settings  │  │  ├─ XQuestionAutoFillModal       │    │
│ │ ├─ Play      │  │  ├─ SpecPreview (endpoint list)  │    │
│ │ └─ BarChart  │  │  ├─ SampleViewerModal button     │    │
│ │ (현재 강조)   │  │  └─ (결과 후) 4단계 진단         │    │
│ │              │  │                                   │    │
│ │ 하단 상태:   │  │ [Section 2: Configuration]       │    │
│ │ endpoints:35 │  │  ├─ Provider 라디오 (OpenAI/Gem) │    │
│ │ params:152   │  │  ├─ EndpointInput                │    │
│ │ done:✓       │  │  ├─ ApiKeyInput (masked)         │    │
│ │              │  │  ├─ ModelMultiSelect (preset)    │    │
│ │              │  │  ├─ RepetitionPicker             │    │
│ │              │  │  └─ EstimatedCostBanner          │    │
│ │              │  │                                   │    │
│ │              │  │ [Section 3: Run]                 │    │
│ │              │  │  ├─ RunButton + Cancel           │    │
│ │              │  │  └─ ProgressMonitor              │    │
│ │              │  │                                   │    │
│ │              │  │ [Section 4: Results]             │    │
│ │              │  │  ├─ StaticDiagnosticPreview      │    │
│ │              │  │     (4단계 카드)                  │    │
│ │              │  │  ├─ ScoreSummaryHeader           │    │
│ │              │  │  ├─ RadarChart 6-axis            │    │
│ │              │  │  ├─ ModelCompareTable            │    │
│ │              │  │  ├─ EndpointHeatmap + Preview    │    │
│ │              │  │  ├─ EndpointDrilldownDrawer      │    │
│ │              │  │  └─ ExportButtons (PNG/JSON/MD)  │    │
│ │              │  │                                   │    │
│ └──────────────┘  └───────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

### 1.2 네비게이션 모델

```
Linear flow (권장):
  Intake → Config → Run → Results
  
Flexible flow (허용):
  - Intake → edit → re-run (같은 세션)
  - Results → [New Evaluation] → Intake (비교 모드)
  
Back button:
  - Results → [Edit Swagger] → back to Intake
  - Config → [Back] → back to Intake
```

---

## 2. Section 1: Spec Intake

### 2.1 Layout

```
┌─────────────────────────────────────────────────────────────┐
│ Spec Intake                                                 │
│ "Upload your OpenAPI 3.1 Swagger and review its quality"   │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ [Tab 1: Drop File]                                          │
│ ╭─────────────────────────────────────────╮                │
│ │  📁 Drop YAML/JSON file here            │                │
│ │  or click to browse                      │                │
│ │                                          │                │
│ │  Supports: .yaml, .yml, .json            │                │
│ │  Max size: 10MB                          │                │
│ ╰─────────────────────────────────────────╰                │
│                                                             │
│ [Tab 2: Paste Text]                                         │
│ ┌─────────────────────────────────────────┐                │
│ │ [Monaco Editor with YAML syntax]        │                │
│ │                                          │                │
│ │ openapi: 3.1.0                          │                │
│ │ info:                                   │                │
│ │   title: My API                         │                │
│ │   version: 1.0.0                        │                │
│ │ paths: ...                              │                │
│ └─────────────────────────────────────────┘                │
│                                                             │
│ [Action buttons]                                            │
│ ┌─────────────────────────────────────────┐                │
│ │ [Parse]  [Clear]                        │                │
│ └─────────────────────────────────────────┘                │
│                                                             │
│ [SpecSummaryCard] (below, appears after parse)             │
│ ╭─────────────────────────────────────────╮                │
│ │ Title: My API v1.0                      │ ✓ Valid       │
│ │ Endpoints: 35 | Parameters: 120         │                │
│ │ x-question coverage: 28/35 (80%)        │                │
│ │                                          │                │
│ │ Quality snapshot:                       │                │
│ │ Description Quality: 72/100              │                │
│ │ Schema Clarity: 68/100                   │                │
│ │                                          │                │
│ │ ⚠️ 7 endpoints missing x-question        │                │
│ │ [Edit now]  [Proceed with auto-fill]     │                │
│ ╰─────────────────────────────────────────╰                │
│                                                             │
│ [XQuestionAutoFillModal] (modal, overlays Sec1)            │
│ (Only shows if coverage < 100%)                            │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Component Details

#### DropZone

```yaml
name: DropZone
location: Sec1, top
states:
  idle:
    - bg: light gray, dashed border
    - text: "📁 Drop YAML/JSON file here"
    - cursor: pointer
  hovering:
    - bg: light blue
    - border: solid blue
  uploading:
    - spinner animation
    - text: "Parsing..."
  error:
    - bg: light red
    - text: "❌ {error message}"
  success:
    - bg: light green
    - text: "✓ Loaded: {filename}"

data_requirements:
  file: File | null
  fileName: string | null
  error: string | null
  
events:
  onDrop: (files: File[]) => void
  onClick: () => FilePickerDialog
  onError: (error: string) => void
  
interaction:
  - Drag file over → state: hovering
  - Drop file → validate + parse → Zustand.setSpec()
  - Click → <input type="file" accept=".yaml,.yml,.json" />
```

#### PasteArea (Monaco Editor)

```yaml
name: PasteArea
location: Sec1, tab: "Paste Text"
language: yaml (default) | json (auto-detect)
height: 400px
features:
  - Syntax highlighting (YAML/JSON)
  - Line numbers
  - Minimap
  - Ctrl+A select all
  - Copy to clipboard shortcut
  
data_requirements:
  content: string
  
events:
  onChangeContent: (content: string) => void
  
interaction:
  - User pastes text → onChange fires
  - [Parse] button → validate + parse
```

#### SpecSummaryCard

```yaml
name: SpecSummaryCard
location: Sec1, below DropZone/PasteArea
visibility: appears after successful parse

layout:
  header:
    title: "{spec.info.title} v{spec.info.version}"
    status: "✓ Valid OpenAPI 3.1" (green) | "❌ Invalid" (red)
  
  main:
    row1:
      - label: "Endpoints:"
        value: "{count}"
      - label: "Parameters:"
        value: "{count}"
    
    row2:
      - label: "x-question coverage:"
        value: "{count}/{total} ({percentage}%)"
        progress_bar: visual bar from 0-100%
        color: red (<50%) | yellow (50-80%) | green (80%+)
    
    row3:
      - label: "Description Quality:"
        value: "{A1}/100"
        bar: horizontal progress
      - label: "Schema Clarity:"
        value: "{A2}/100"
        bar: horizontal progress
  
  footer:
    warning: (if coverage < 100%)
      text: "⚠️ {missing_count} endpoints missing x-question"
      action_buttons:
        - "Edit now" → focus textarea, highlight missing endpoints
        - "Auto-fill" → openModal(XQuestionAutoFillModal)

data_requirements:
  spec.info.title: string
  spec.info.version: string
  endpointCount: number
  parameterCount: number
  xQuestionCoverage: number (0-100)
  A1_score: number | null
  A2_score: number
  missingEndpoints: string[]
  
events:
  onEditClick: () => void
  onAutoFillClick: () => void
  
styling:
  - Card component (shadcn)
  - Border: light gray
  - Padding: 16px
  - Spacing between rows: 12px
```

#### XQuestionAutoFillModal

```yaml
name: XQuestionAutoFillModal
location: Sec1, modal overlay
visibility: triggered by [Auto-fill] button or coverage < 100% on initial parse

layout:
  header:
    title: "Review Auto-Generated x-questions"
    description: "AI has generated natural language intents for endpoints without x-question. Review and edit if needed."
  
  content:
    list_of_questions:
      - For each missing endpoint:
        - Endpoint name (bold): "GET /api/users/{id}"
        - Generated question (editable textarea):
          > "Retrieve detailed profile information for a specific user by their ID"
        - Buttons: [Edit] [Keep] [Remove]
        - Edit mode (onclick):
          - Textarea becomes focus + editable
          - Buttons change to [Save] [Cancel]
  
  footer:
    action_buttons:
      - "[Cancel]" → close modal, back to Sec1
      - "[Approve All]" → Zustand.approveXQuestions()
      - "[Custom Review]" → show checkboxes, user selects which to keep

data_requirements:
  autoGeneratedQuestions: {
    endpoint: string;
    suggested: string;
    confidence?: number;
    approved?: boolean;
  }[]
  
events:
  onEdit: (endpoint: string, newText: string) => void
  onApprove: () => void
  onCancel: () => void
  
interaction:
  - Modal opens → show 5-10 top endpoints first (virtualized)
  - User scrolls → load more endpoints
  - User edits → input is marked as modified (visual cue)
  - [Approve All] → all questions locked, move to Config
  - [Cancel] → discard changes, back to Sec1 (keep original coverage)

styling:
  - Dialog component (shadcn)
  - Overlay: semi-transparent black
  - Max height: 80vh (scrollable content)
  - Responsive: on mobile, full-screen dialog
```

#### StaticDiagnosticPreview

```yaml
name: StaticDiagnosticPreview
location: Sec1, below SpecSummaryCard
visibility: appears after A1, A2 computation

layout:
  header:
    title: "Quality Snapshot"
    subtitle: "(A1) Description Quality & (A2) Schema Clarity"
  
  content:
    two_column_layout:
      column1:
        metric: "Description Quality"
        score: "{A1}/100" (large font, colored)
        color: red (<50%) | yellow (50-80%) | green (80%+)
        details:
          - "✓ Summary provided: X/Y endpoints"
          - "✓ Parameters described: X%"
          - "⚠️ Clarity score: X/100" (LLM judgment)
        cta: "[See details]" → expandable
      
      column2:
        metric: "Schema Clarity"
        score: "{A2}/100" (large font, colored)
        details:
          - "✓ Type specified: X%"
          - "✓ Required marked: X%"
          - "✓ Constraints (enum/pattern): X%"
          - "⚠️ Examples provided: X%"
          - "ℹ️ $ref reuse: X%"
        cta: "[See details]" → expandable
    
    expandable_details:
      description:
        - "Score breakdown (Zod schema): ..."
        - "Weights: type 30%, required 30%, constraints 20%, ..."
        - "Improvement tips: ..."

data_requirements:
  A1_score: number | null (may be pending if LLM call slow)
  A2_score: number
  A2_breakdown: {
    typeRatio: number;
    requiredRatio: number;
    constraintRatio: number;
    exampleRatio: number;
    refRatio: number;
  }
  A1_breakdown?: {
    [description]?: string;
  }
  
events:
  onExpandDetails: () => void
  onCollapseDetails: () => void
  
styling:
  - Card with two columns
  - Border-left: 4px, color-coded
  - Responsive: stack on mobile
```

---

## 3. Section 2: Configuration

### 3.1 Layout

```
┌─────────────────────────────────────────────────────────────┐
│ Configuration                                               │
│ "Set up your LLM evaluation parameters"                     │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ [Row 1: LLM Gateway]                                        │
│ ┌─────────────────────────────────────────┐                │
│ │ Endpoint (URL)                          │                │
│ │ https://llm-api.company.com/v1/...      │                │
│ │ 🔗 Verify                               │                │
│ └─────────────────────────────────────────┘                │
│                                                             │
│ [Row 2: Authentication]                                     │
│ ┌─────────────────────────────────────────┐                │
│ │ API Key                                 │                │
│ │ ••••••••••••••• [👁️ Show/Hide]          │                │
│ │ (Stored in sessionStorage only)         │                │
│ └─────────────────────────────────────────┘                │
│                                                             │
│ [Row 3: Model Selection]                                    │
│ ┌─────────────────────────────────────────┐                │
│ │ Models (select multiple)                │                │
│ │                                          │                │
│ │ [gpt-4] ✓           [gpt-4-turbo]       │                │
│ │ [claude-3-sonnet] ✓ [claude-3-opus]    │                │
│ │ [custom-model]                          │                │
│ │ [+ Add Custom]                          │                │
│ │                                          │                │
│ │ Recent: gpt-4, gpt-4-turbo (saved)      │                │
│ └─────────────────────────────────────────┘                │
│                                                             │
│ [Row 4: Repetitions]                                        │
│ ┌─────────────────────────────────────────┐                │
│ │ How many times to run each evaluation?  │                │
│ │ [1] [3] [5]                             │                │
│ │ Selected: 3 (middle)                    │                │
│ │                                          │                │
│ │ Why repetitions?                         │                │
│ │ > Run once: fast, but results vary      │                │
│ │ > Run 3x: standard, measures stability   │                │
│ │ > Run 5x: thorough, good for reports    │                │
│ └─────────────────────────────────────────┘                │
│                                                             │
│ [Row 5: Advanced Options (collapsible)]                     │
│ ┌─────────────────────────────────────────┐                │
│ │ Temperature: [slider 0 ← → 2]  0.1      │                │
│ │ Max tokens: [input] 200                 │                │
│ │ Timeout (sec): [input] 30                │                │
│ │ Concurrency: [1] [3] [5]                │                │
│ └─────────────────────────────────────────┘                │
│                                                             │
│ [Banner: Estimated Cost]                                    │
│ ╭─────────────────────────────────────────╮                │
│ │ ⏱️  35 endpoints × 2 models × 3 repeats = 210 calls      │
│ │ ~15min  ~$2.50                                           │
│ │ ⚠️ Large evaluation. May take 10-15 minutes.             │
│ │    [Start anyway] or [Reduce scope]                      │
│ ╰─────────────────────────────────────────╰                │
│                                                             │
│ [Action Buttons]                                            │
│ ┌─────────────────────────────────────────┐                │
│ │ [← Back to Spec]  [Next: Run →]         │                │
│ └─────────────────────────────────────────┘                │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 Component Details

#### EndpointInput

```yaml
name: EndpointInput
type: TextInput with validation
placeholder: "https://llm-api.company.com/v1/chat/completions"

validation:
  - Must be valid URL
  - Must start with https:// (HTTP rejected)
  - Must be reachable (optional verify button)

data_requirements:
  value: string
  error?: string
  isVerifying?: boolean
  isReachable?: boolean

events:
  onChange: (value: string) => void
  onVerify: () => verify endpoint reachability
  onError: (error: string) => void

interaction:
  - User types → onChange fires → validate URL format
  - [Verify] button → POST empty request to endpoint
    - Success → check mark + "✓ Reachable"
    - Timeout → warning "Could not verify (timeout)"
    - Error → error message

styling:
  - Input component (shadcn)
  - Icon: link icon left side
  - Label: "LLM Gateway Endpoint"
  - Helper text: "OpenAI-compatible interface"
```

#### ApiKeyInput

```yaml
name: ApiKeyInput
type: PasswordInput with show/hide
placeholder: "sk-xxx..."

data_requirements:
  value: string (masked in UI)
  isVisible: boolean
  error?: string

events:
  onChange: (value: string) => Zustand.setConfig({ apiKey: value })
  onToggleVisibility: () => setState({ isVisible: !isVisible })

security:
  - Value stored in sessionStorage (auto-purged on page close)
  - Value NOT logged to console
  - Value passed via Authorization header (not in URL)
  - Value NOT persisted to disk

interaction:
  - User pastes key → [👁️] button toggles visibility
  - Display: "••••••••••••• [Show]"
  - On toggle show: "sk-1234567890abcdef [Hide]"

styling:
  - Password input component
  - Icon: key icon left side
  - Helper text: "(Stored in browser sessionStorage, cleared on page close)"
```

#### ModelMultiSelect

```yaml
name: ModelMultiSelect
type: Multi-select with chips
layout:
  presets:
    row1: [gpt-4, gpt-4-turbo, claude-3-sonnet]
    row2: [claude-3-opus, ... (expand)]
  
  custom_input:
    placeholder: "Enter model name, press Enter"
    [+ Add]

data_requirements:
  selectedModels: string[]
  recentModels: string[] (from localStorage, optional)
  suggestedModels: string[] (hardcoded presets)

events:
  onSelect: (model: string) => void
  onDeselect: (model: string) => void
  onAddCustom: (model: string) => void
  onRemoveCustom: (model: string) => void

validation:
  - At least 1 model selected
  - Max 5 models
  - Duplicate check

interaction:
  - Click chip → add to selected (with checkmark)
  - Click again → remove
  - Custom input → type model name + Enter → add custom
  - Each selected model shown as removable chip

styling:
  - Chip component (shadcn Badge)
  - Selected: blue background, white text
  - Unselected: gray background, clickable
  - Custom input: text field with button
```

#### RepetitionPicker

```yaml
name: RepetitionPicker
type: SegmentedControl (radio buttons)
options: [1, 3, 5]

data_requirements:
  selectedValue: 1 | 3 | 5

events:
  onChange: (value) => Zustand.setConfig({ repetitions: value })

interaction:
  - Click button → select value
  - Only one selected at a time
  - Visual feedback: selected button is highlighted

styling:
  - ButtonGroup component (shadcn)
  - Selected: blue background
  - Unselected: light gray background
  - Padding: 8px per button
```

#### EstimatedCostBanner

```yaml
name: EstimatedCostBanner
type: Alert/Banner
visibility: always visible, updated when config changes

content:
  row1:
    icon: ⏱️
    text: "{endpoints} endpoints × {models} models × {repetitions} repeats = {total} calls"
  
  row2:
    icon: 💰
    text: "~${cost} (~{duration}min)"
  
  warning: (if total > 100 calls)
    icon: ⚠️
    text: "Large evaluation. May take {duration} minutes."
    action: "[Reduce scope] [Continue anyway]"

data_requirements:
  totalCalls: number
  estimatedTokens: number
  estimatedCostUSD: number
  estimatedDurationSeconds: number
  hasWarning: boolean

events:
  onReduce: () => suggest reducing models or repetitions
  onContinue: () => keep config, proceed

calculation:
  totalCalls = endpointCount * modelCount * repetitions
  estimatedTokens = totalCalls * 300 (rough avg)
  estimatedCostUSD = (estimatedTokens / 1_000_000) * 15 (GPT-4 rate)
  estimatedDurationSeconds = (totalCalls / concurrency) * 2

styling:
  - Alert component (shadcn)
  - Color: yellow (warning) or green (ok)
  - Icon left, text right
  - Dismissible: false
```

---

## 4. Section 3: Run

### 4.1 Layout

```
┌─────────────────────────────────────────────────────────────┐
│ Evaluate                                                    │
│ "Run LLM Function Calling evaluation"                       │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ [RunButton] (primary action)                                │
│ ╭─────────────────────────────────────────╮                │
│ │ [Evaluate]  or  [Cancel] (during run)   │                │
│ │ state: idle | running | paused | done   │                │
│ ╰─────────────────────────────────────────╰                │
│                                                             │
│ [ProgressMonitor]                                           │
│ (only visible when isEvaluating = true)                    │
│                                                             │
│ ┌─ Overall Progress ────────────────────┐                  │
│ │ 127 / 210 completed (60%)              │                  │
│ │ ████████░░░░░░░░░░░░ [60%]             │                  │
│ │ Estimated remaining: 8 minutes         │                  │
│ └───────────────────────────────────────┘                  │
│                                                             │
│ ┌─ Per-Model Progress ──────────────────┐                  │
│ │ gpt-4: 70/70 (100%)  ✓                 │                  │
│ │ ████████████████████ [100%]            │                  │
│ │                                        │                  │
│ │ gpt-4-turbo: 57/70 (81%)               │                  │
│ │ █████████████████░░░ [81%]             │                  │
│ │                                        │                  │
│ │ claude-3-sonnet: 0/70 (0%) (pending)   │                  │
│ │ ░░░░░░░░░░░░░░░░░░░░ [0%]              │                  │
│ └───────────────────────────────────────┘                  │
│                                                             │
│ ┌─ Current Task ────────────────────────┐                  │
│ │ Processing: GET /api/users/{id}        │                  │
│ │ [gpt-4-turbo] Repetition 2/3            │                  │
│ │ ⏳ 2 seconds elapsed                    │                  │
│ └───────────────────────────────────────┘                  │
│                                                             │
│ ┌─ Failures (if any) ───────────────────┐                  │
│ │ ⚠️ 3 failed tasks                      │                  │
│ │ - POST /api/items (gpt-4): timeout     │                  │
│ │ - DELETE /api/users (gpt-4-turbo): ... │                  │
│ │ [Retry failed] [Skip and continue]     │                  │
│ └───────────────────────────────────────┘                  │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 Component Details

#### RunButton

```yaml
name: RunButton
type: PrimaryButton with state machine

states:
  idle:
    label: "Evaluate"
    onClick: startEvaluation()
    disabled: false if all config valid, true otherwise
  
  running:
    label: "Cancel"
    onClick: cancelEvaluation()
    disabled: false
    spinner: true (animated)
  
  paused:
    label: "Resume"
    onClick: resumeEvaluation()
    disabled: false
    icon: play
  
  done:
    label: "Done" (read-only)
    disabled: true
    icon: checkmark
    onClick: none

data_requirements:
  state: 'idle' | 'running' | 'paused' | 'done'
  isLoading: boolean

events:
  onStart: () => Zustand.startEvaluation()
  onCancel: () => Zustand.cancelEvaluation()
  onResume: () => Zustand.resumeEvaluation()

styling:
  - Button component (shadcn)
  - Size: lg (large)
  - Color: blue (primary) | gray (disabled)
  - Spinner: only when running
```

#### ProgressMonitor

```yaml
name: ProgressMonitor
visibility: only when isEvaluating = true

layout:
  section1_overall:
    title: "Overall Progress"
    stats:
      - "{completed} / {total} completed ({percentage}%)"
      - "⏱️ Remaining: ~{estimatedMinutes} minutes"
    progress_bar:
      value: percentage
      animated: true
      color: blue
  
  section2_per_model:
    title: "Per-Model Progress"
    for_each_model:
      row:
        - model_name
        - "{completed}/{total} ({percentage}%)"
        - checkmark (if 100%)
        - progress_bar (colored)
  
  section3_current_task:
    title: "Current Task"
    content:
      - "Processing: {endpoint}"
      - "[{model}] Repetition {current}/{total}"
      - "⏳ {elapsed} seconds"
  
  section4_failures:
    title: "Failures (if any)"
    visibility: only if failures.length > 0
    content:
      for_each_failure:
        - "⚠️ {endpoint} ({model}): {error_message}"
    action_buttons:
      - "[Retry failed]" → retry with exponential backoff
      - "[Skip and continue]" → mark as N/A, continue

data_requirements:
  progress: {
    completed: number;
    total: number;
    completedPerModel: Record<string, number>;
    totalPerModel: Record<string, number>;
    currentEndpoint?: string;
    currentModel?: string;
    currentRepetition?: number;
    elapsedSeconds: number;
    failures: Array<{
      taskId: string;
      endpoint: string;
      model: string;
      error: string;
      retries: number;
    }>;
  }

events:
  onRetryFailed: () => void
  onSkipFailed: () => void

interaction:
  - Update every 500ms (from sessionStorage polling)
  - Smooth progress bar animation
  - Timestamp updates in real-time
  - Failures appear as they occur

styling:
  - Card layout with sections
  - Progress bars: rounded corners, 100% width
  - Colors: blue (primary), yellow (warning), green (success)
  - Typography: mono font for timings
```

---

## 5. Section 4: Results

### 5.1 Top Layout (Summary)

```
┌─────────────────────────────────────────────────────────────┐
│ Results                                                     │
│ "Evaluation complete. Review 6-axis scores and analysis."   │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ [ScoreSummaryHeader]                                        │
│ ╔═════════════════════════════════════════╗                │
│ ║                                         ║                │
│ ║  gpt-4           gpt-4-turbo   claude   ║                │
│ ║  78.2/100        76.5/100      71.3/100║                │
│ ║  ███████░░░░░░░░ ██████░░░░░░░░ ███░░░░││                │
│ ║  ✓ Best          — Model       ○ Weakest║               │
│ ║                                         ║                │
│ ║ Overall (avg): 75.3/100                 ║                │
│ ║ Change from previous: +2.1 (if compare) ║                │
│ ║                                         ║                │
│ ╚═════════════════════════════════════════╝                │
│                                                             │
│ [RadarChart 6-Axis]                                         │
│ ┌────────────────────────────────────────┐                │
│ │                                        │                │
│ │         A1 (Description)                │                │
│ │                 ╱╲                      │                │
│ │               ╱  A2 (Schema)             │                │
│ │  A6 (Refusal) ╱────────╲                │                │
│ │              ╱          A3(Selection)    │                │
│ │             ╱            ╲               │                │
│ │            ╱              ╲              │                │
│ │           ╱──────────────── A4 (Args)   │                │
│ │                    ╲  ╱                  │                │
│ │                     A5 (Plausibility)    │                │
│ │                                        │                │
│ │ Legend: ─── gpt-4  ─── gpt-4-turbo    │                │
│ │         ─── claude-3-sonnet              │                │
│ │                                        │                │
│ └────────────────────────────────────────┘                │
│                                                             │
│ [ModelCompareTable]                                         │
│ ┌────────────────────────────────────────────────┐         │
│ │ Model            │ A1  │ A2 │ A3  │ A4  │ A5 │ A6 │ Avg   │
│ ├──────────────────┼─────┼────┼────┼────┼────┼───┼────┤    │
│ │ gpt-4           │ 72  │ 68 │ 100 │ 100 │ 92 │ 65│ 78.2 │    │
│ │ gpt-4-turbo     │ 72  │ 68 │ 100 │ 100 │ 85 │ 62│ 76.5 │    │
│ │ claude-3-sonnet │ 70  │ 68 │  92 │  95 │ 80 │ 55│ 71.3 │    │
│ │                                                  │ ▲ Sort │   │
│ └────────────────────────────────────────────────┘         │
│ (Expandable: show stdev if repetitions > 1)               │
│                                                             │
│ [Tabs or Toggle]                                            │
│ ┌─────────────────────────────┐                           │
│ │ [📊 Charts] [📋 Breakdown]   │                           │
│ │  (Charts shows radar)        │                           │
│ │  (Breakdown shows table)     │                           │
│ └─────────────────────────────┘                           │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Bottom Layout (Analysis)

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│ [EndpointHeatmap]                                           │
│ ┌────────────────────────────────────────────┐             │
│ │ Endpoint Scores (6-axis × endpoints)       │             │
│ │                                            │             │
│ │ Endpoint           │ A1 │ A2 │ A3 │ A4 │..│ Avg  │     │
│ ├─────────────────────┼────┼────┼────┼────┼...┼────┤     │
│ │ GET /users          │ 72 │ 68 │100 │100 │...│ 83  │ 🟢   │
│ │ POST /users         │ 75 │ 70 │100 │100 │...│ 83  │ 🟢   │
│ │ GET /users/{id}     │ 70 │ 65 │100 │100 │...│ 81  │ 🟢   │
│ │ DELETE /users/{id}  │ 50 │ 45 │  0 │  0 │...│ 30  │ 🔴   │ ← Problem!
│ │ PUT /users/{id}     │ 72 │ 68 │100 │100 │...│ 82  │ 🟢   │
│ │ GET /products       │ 68 │ 62 │ 80 │ 85 │...│ 69  │ 🟡   │
│ │                                            │             │
│ │ Color legend: 🔴 <40  🟡 40-60  🟢 60-80  🟣 80-100    │
│ │                                            │             │
│ │ [Click any row to drilldown]                │             │
│ └────────────────────────────────────────────┘             │
│                                                             │
│ [EndpointDrilldownDrawer] (side panel, on row click)       │
│ ┌────────────────────────────────────────────┐             │
│ │ [← Back] DELETE /users/{id}           [x]  │             │
│ ├────────────────────────────────────────────┤             │
│ │                                            │             │
│ │ Endpoint: DELETE /users/{id}               │             │
│ │ x-question: "Delete a specific user"      │             │
│ │                                            │             │
│ │ [Tab: Scores]                              │             │
│ │ ┌────────────────────────────────────┐    │             │
│ │ │ A3: Endpoint Selection       0/100 │    │             │
│ │ │ ❌ Issue: Function call failed     │    │             │
│ │ │                                    │    │             │
│ │ │ A4: Required Args         0/100    │    │             │
│ │ │ ❌ LLM did not select function     │    │             │
│ │ │                                    │    │             │
│ │ │ A5: Plausibility          0/100    │    │             │
│ │ │ ❌ No function call to evaluate    │    │             │
│ │ │                                    │    │             │
│ │ │ A6: Refusal                 ?      │    │             │
│ │ │ (requires OOS evaluation)          │    │             │
│ └────────────────────────────────────┘    │             │
│ │                                            │             │
│ │ [Tab: LLM Response]                        │             │
│ │ ┌────────────────────────────────────┐    │             │
│ │ │ Model: gpt-4 (repetition 1 of 3)   │    │             │
│ │ │                                    │    │             │
│ │ │ User intent:                       │    │             │
│ │ │ > "Delete a specific user"         │    │             │
│ │ │                                    │    │             │
│ │ │ LLM Response (raw):                │    │             │
│ │ │ {                                  │    │             │
│ │ │   "choices": [{                    │    │             │
│ │ │     "message": {                   │    │             │
│ │ │       "content": null,             │    │             │
│ │ │       "function_call": null        │    │             │
│ │ │     }                              │    │             │
│ │ │   }]                               │    │             │
│ │ │ }                                  │    │             │
│ │ │                                    │    │             │
│ │ │ ⚠️ Issue: No function_call in msg  │    │             │
│ │ │ Judge comment: "LLM refused or     │    │             │
│ │ │                didn't match"       │    │             │
│ │ │                                    │    │             │
│ │ │ [Show details]                     │    │             │
│ │ │                                    │    │             │
│ │ │ Suggestion:                        │    │             │
│ │ │ > Check endpoint description      │    │             │
│ │ │ > Add example values               │    │             │
│ │ │ > Clarify parameter requirements  │    │             │
│ │ │                                    │    │             │
│ └────────────────────────────────────┘    │             │
│ │                                            │             │
│ │ [Tab: All Repetitions]                     │             │
│ │ (Show scores for all 3 reps, stdev)        │             │
│ │                                            │             │
│ └────────────────────────────────────────────┘             │
│                                                             │
│ [ExportButtons] (bottom sticky)                            │
│ ┌─────────────────────────────────────┐                   │
│ │ [📥 Export PNG] [📥 Export JSON]     │                   │
│ │ [📥 Export Markdown]                 │                   │
│ └─────────────────────────────────────┘                   │
│                                                             │
│ [Action Buttons] (sticky footer)                           │
│ ┌─────────────────────────────────────┐                   │
│ │ [← Edit Swagger] [New Evaluation →] │                   │
│ └─────────────────────────────────────┘                   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 5.3 Component Details

#### ScoreSummaryHeader

```yaml
name: ScoreSummaryHeader
layout: 3-column (one per model, responsive)

per_model_card:
  header:
    - Model name (e.g., "gpt-4")
    - Overall score "{score}/100" (large, colored)
  body:
    - Progress bar (0-100)
    - Score color: red (<40), yellow (40-60), green (60-80), purple (80-100)
  footer:
    - Badge: "✓ Best" (if max) | "— Baseline" | "○ Weakest" (if min)

data_requirements:
  models: string[]
  scores: Record<string, number>
  comparison?: {
    previous_score: number;
    delta: number;
    direction: 'up' | 'down' | 'stable';
  }

styling:
  - Card component (shadcn)
  - 3-column grid (responsive: 1 col on mobile)
  - Shadow on hover
  - Border-bottom: 4px, color-coded
```

#### RadarChart (Recharts)

```yaml
name: RadarChart6Axis
library: recharts (built-in RadarChart)

axes: [A1, A2, A3, A4, A5, A6]
domain: [0, 100]
names_abbreviations:
  A1: "Description"
  A2: "Schema"
  A3: "Selection"
  A4: "Args"
  A5: "Plausibility"
  A6: "Refusal"

data_format: { axis: "A1", gpt-4: 72, gpt4-turbo: 72, claude: 70 }

features:
  - Multi-model overlay (one Radar per model)
  - Fill opacity: 0.25 per model
  - Different colors per model
  - Legend (bottom)
  - Tooltip on hover
  - Responsive width

styling:
  - Width: 100% (container)
  - Height: 400px
  - Colors (from Recharts): #8884d8 (blue), #82ca9d (green), #ffc658 (yellow)
  - Responsive: scale down on mobile
```

#### ModelCompareTable

```yaml
name: ModelCompareTable
columns:
  - Model (left, sticky)
  - A1 (numeric, sortable)
  - A2 (numeric, sortable)
  - A3 (numeric, sortable)
  - A4 (numeric, sortable)
  - A5 (numeric, sortable)
  - A6 (numeric, sortable)
  - Avg (numeric, sortable)
  - Stdev (if repetitions > 1, optional column)

rows:
  - One row per model
  - Cell colors: red (<40), yellow (40-60), green (60-80), purple (80-100)
  - Stdev shown as (mean ± stdev) format

data_requirements:
  models: string[]
  scores: {
    model: string;
    A1?: number;
    A2: number;
    A3: number;
    A4: number;
    A5: number;
    A6: number;
    overall: number;
    stdev?: {
      A1?: number;
      A2?: number;
      ...
    };
  }[]

events:
  onSort: (column: string, direction: 'asc' | 'desc') => void

styling:
  - DataTable component (shadcn)
  - Sticky left column (model name)
  - Sortable header (click to sort)
  - Highlight row on hover
  - Responsive: horizontal scroll on mobile
```

#### EndpointHeatmap

```yaml
name: EndpointHeatmap
type: Table/Matrix

columns:
  - Endpoint (left, sticky, expandable)
  - A1, A2, A3, A4, A5, A6 (one per column)
  - Average (last column)

rows:
  - One row per endpoint
  - Cell: score (0-100), color-coded
  - Clickable: on click → open drilldown drawer

cell_colors:
  0-40: red (#ef4444)
  40-60: yellow (#eab308)
  60-80: green (#22c55e)
  80-100: purple (#a855f7)

data_requirements:
  endpoints: {
    endpoint: string;
    scores: Record<string, number>; // { A1, A2, ... }
    overall: number;
  }[]

events:
  onRowClick: (endpoint: string) => openDrilldown(endpoint)

interaction:
  - Cursor: pointer on row
  - Highlight on hover
  - Click → drawer slides in from right

styling:
  - DataTable component
  - Sticky left column (endpoint name)
  - Responsive: horizontal scroll on mobile
  - Cell padding: 8px
```

#### EndpointDrilldownDrawer

```yaml
name: EndpointDrilldownDrawer
type: Drawer (slide-in panel from right)

layout:
  header:
    - [← Back] {endpoint_name} [x]
    - Subtitle: "x-question: '{question}'"
  
  tabs:
    - Scores (default)
    - LLM Response (detailed)
    - All Repetitions (if rep > 1)
    - Improvement Tips
  
  content_per_tab:
    
    [Scores Tab]:
      for_each_axis (A1, A2, A3, A4, A5, A6):
        card:
          title: "{axis_name}"
          score: "{score}/100" (colored)
          status: "✓ Good" | "⚠️ Warning" | "❌ Issue"
          details:
            - Metric explanation
            - Judge feedback (if LLM-as-Judge)
            - Specific issue (if score < 80)
          cta: "[Show details]" (expands)
      
      footer:
        - "Evaluation timestamp: {date}"
        - "Duration: {seconds}s"
    
    [LLM Response Tab]:
      raw_response:
        - User intent (x-question)
        - Available functions (list)
        - Selected function (if any)
        - Arguments (if any)
        - LLM reasoning (if available)
      
      analysis:
        - Judge verdict: "{verdict}"
        - Reason: "{reason}"
        - Confidence: "{confidence}%"
      
      suggestion:
        - "[Issue found]" → improvement suggestions
        - Code snippet (before/after if applicable)
    
    [All Repetitions Tab]:
      (only if repetitions > 1)
      table:
        columns: Repetition, A3, A4, A5, A6, Notes
        rows: per repetition
      
      stats:
        - Mean: {value}
        - Stdev: {value}
        - Min/Max: {values}
      
      note: "Consistency check: is score stable across runs?"
    
    [Improvement Tips Tab]:
      suggestions_list:
        - "Tip 1: {actionable suggestion}"
        - "Tip 2: {..."
        - "Example: {code or description}"
      
      related_endpoints: (if applicable)
        - "Similar endpoints that score well:"
        - "- {endpoint_name} (scored {score})"

data_requirements:
  selectedEndpoint: string
  endpointScores: {
    A1: number;
    A2: number;
    A3: number;
    A4: number;
    A5: number;
    A6: number;
  }
  llmResponse: LLMResponse
  parsedFunctionCall: ParsedFunctionCall | null
  scoringDetails: {...}
  allRepetitions: ScoreRecord[] (if rep > 1)

events:
  onClose: () => setState({ selectedEndpoint: null })
  onExpandDetails: (axis: string) => void

styling:
  - Drawer component (shadcn)
  - Width: 50vw (or full on mobile)
  - Overlay: semi-transparent
  - Animation: slide-in from right
  - Header: sticky
  - Content: scrollable
```

#### ExportButtons

```yaml
name: ExportButtons
layout: Horizontal flex, sticky footer

buttons:
  [📥 Export PNG]:
    onClick: exportToPNG()
    generates: chart image + table (combined)
    filename: "swagger-eval-{timestamp}.png"
    success: toast "✓ PNG exported"
  
  [📥 Export JSON]:
    onClick: exportToJSON()
    generates: full EvaluationResult object
    filename: "swagger-eval-{timestamp}.json"
    success: toast "✓ JSON exported"
  
  [📥 Export Markdown]:
    onClick: exportToMarkdown()
    generates: formatted report (text)
    filename: "swagger-eval-{timestamp}.md"
    content: 
      - Title + metadata
      - Summary (overall score, best/worst)
      - Per-model breakdown
      - Heatmap table
      - Weak endpoints + suggestions
    success: toast "✓ Markdown exported"

events:
  onExportPNG: () => canvas.toBlob() → download
  onExportJSON: () => JSON.stringify() → download
  onExportMarkdown: () => generateMarkdown() → download

styling:
  - Button group (shadcn)
  - Sticky footer: position fixed, bottom 0
  - Background: white, shadow on top
  - Padding: 16px
  - Responsive: stack on mobile
```

---

## 6. 반응형 및 접근성

### 6.1 Breakpoints

```
Mobile (< 640px):
  - All sections: full width
  - Modals: full-screen
  - Drawers: full-height
  - Radar chart: 250px height
  - Text: smaller font

Tablet (640px - 1024px):
  - Sections: 2-column where applicable
  - Wizard: single column, full width
  - Modals: 80% width

Desktop (> 1024px):
  - Sections: multi-column
  - Wizard: optimal width ~1200px
  - Modals: standard width
```

### 6.2 Accessibility

```
- ARIA labels on buttons
- Color not sole indicator (icons + text)
- Keyboard navigation (Tab, Enter, Esc)
- Focus indicators (blue outline)
- Screen reader support
- Form labels <label> associations
```

---

## 7. 상태 전이 다이어그램

```
┌─────────────┐
│   Intake    │ ← Initial
└──────┬──────┘
       │ [spec valid + x-questions approved]
       ▼
┌─────────────┐
│  Config     │ ← Config setup
└──────┬──────┘
       │ [all required fields filled]
       ▼
┌─────────────┐
│   Run       │ ← Evaluation in progress
└──────┬──────┘
       │ [all tasks complete]
       ▼
┌─────────────┐
│  Results    │ ← Final, analysis mode
└──────┬──────┘
       │ [Edit Swagger]
       ├─────────────── back to Intake
       │
       │ [New Evaluation]
       └─────────────── back to Intake (fresh)
```

---

## 8. 문서 참조

- **05-features.md**: F1/F2/F3 기능 상세
- **04-data-model.md**: 데이터 스키마
- **03-architecture.md**: UI 상태 관리
