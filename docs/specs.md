
# Survival Guardian — Project Specification

## 1. Project Overview

**Product Name:** Survival Guardian

**Product Type:** AI-powered adaptive survival companion

**Core Concept:**

Survival Guardian is a personal survival companion designed to guide people through emergencies, disasters, and extreme survival situations.

Imagine suddenly finding yourself alone during a zombie outbreak, earthquake, flood, or another emergency. You have limited resources, incomplete information, and no one to guide you.

Survival Guardian acts as your digital guardian angel: it assesses your situation, identifies immediate threats, and provides practical, prioritized survival instructions.

It is not simply a chatbot that answers survival questions. It continuously adapts its guidance as the user's circumstances change.

## 2. Main Objectives

The application must:

1. Understand the user's current emergency or survival situation.
2. Identify immediate threats and missing information.
3. Classify the urgency of the situation.
4. Generate clear, prioritized survival instructions.
5. Adapt recommendations according to available resources.
6. Remember relevant information throughout the current session.
7. Reassess the situation when the user provides updates.
8. Provide both real-world emergency guidance and a fictional Apocalypse Mode.

## 3. Target Experience

The application should feel like a calm, intelligent, protective survival companion.

### Personality

The AI should have an adaptive personality:

- Calm and reassuring during stressful situations.
- Direct and concise during critical emergencies.
- Analytical when assessing threats.
- Practical when recommending actions.
- Supportive without giving generic motivational speeches.

The AI must prioritize useful instructions over lengthy explanations.

## 4. Core Features

### Feature 1: Situation Assessment Engine

The user describes their current situation in natural language.

Examples:

- "There is an earthquake happening and I am on the third floor."
- "I am alone in a building and there is a zombie outbreak outside."
- "Someone has been bitten by a snake."
- "There is flooding near my house."

The AI should:

1. Understand the situation.
2. Identify possible threats.
3. Identify injuries or immediate dangers.
4. Determine what information is missing.
5. Ask relevant follow-up questions when necessary.
6. Generate an initial assessment.

Do not overwhelm the user with unnecessary questions.

For critical emergencies, provide immediate safety guidance before asking questions.

### Feature 2: Urgency Classification

Every assessed situation should receive one of four urgency levels:

- **CRITICAL:** Immediate danger to life or serious injury.
- **HIGH:** Significant danger requiring urgent action.
- **MODERATE:** Potential danger that requires preparation or monitoring.
- **LOW:** Preventive guidance or general survival planning.

The urgency level must include a short explanation.

The system must not present urgency classifications as medical diagnoses or predictions of survival probability.

### Feature 3: Prioritized Survival Action Plan

After assessing the situation, generate an organized action plan.

Structure:

**DO THIS NOW**
- Immediate actions that reduce danger.
- Actions that protect life and prevent further harm.

**NEXT STEPS**
- What the user should do after immediate threats are addressed.

**PREPARE**
- Resources, equipment, and information the user should gather.

**AVOID**
- Dangerous actions or common mistakes.

Instructions should be:
- Clear and actionable.
- Ordered by priority.
- Adapted to the user's circumstances.
- Realistic about available resources.

Avoid generic advice that does not relate to the described situation.

### Feature 4: Adaptive Survival Companion

This is one of the application's most important features.

The AI must maintain relevant context throughout the current session.

The user should be able to provide updates such as:

- "I have run out of drinking water."
- "Someone with me is injured."
- "The exit is blocked."
- "I found a first-aid kit."
- "There are other survivors nearby."

The system should:
1. Understand the new information.
2. Update its understanding of the situation.
3. Reassess urgency when necessary.
4. Revise the action plan.
5. Explain what has changed.

The assistant must not forget important details from earlier messages in the same survival session.

### Feature 5: Inventory Manager

Users should be able to record and manage available survival resources.

Inventory categories:

- Food
- Drinking water
- Medical supplies
- Tools and equipment
- Shelter
- Clothing
- Communication devices
- Transportation
- Other resources

Users should be able to:

- Add an item.
- Edit an item.
- Delete an item.
- View their inventory.
- Update item quantities.

The application should persist inventory data locally.

The AI should use available inventory information when generating survival recommendations.

For example, if the user has no clean drinking water, recommendations should account for that limitation.

### Feature 6: Survival Knowledge Base

Create a small, organized knowledge base containing practical survival and emergency information.

Initial topics:

1. Earthquakes
2. Floods
3. Severe bleeding
4. Snakebites
5. Water safety
6. Food safety
7. Basic emergency preparedness
8. Shelter and personal safety

Each knowledge entry should include:
- Topic title.
- Short explanation.
- Practical guidance.
- Important warnings.
- Reliable source attribution.

Use reputable sources such as WHO, CDC, FEMA, and recognized emergency-response organizations where applicable.

Do not invent medical procedures, treatments, or remedies.

### Feature 7: Apocalypse Mode

This is the application's special feature.

Apocalypse Mode simulates extreme fictional survival scenarios, including:

- Zombie outbreaks.
- Societal collapse.
- Limited food and water.
- Dangerous environments.
- Isolation.
- Finding shelter.
- Resource management.
- Encountering other survivors.

The AI should adapt its personality and recommendations to the scenario.

For example:

User:
"There has been a zombie outbreak. I am alone inside an office building."

The assistant should assess:
- Current location.
- Possible threats.
- Available exits.
- Available supplies.
- Shelter options.
- Communication possibilities.

It should then generate a practical survival plan.

Apocalypse Mode must be clearly distinguished from real-world emergency guidance. Fictional threats should never be presented as real medical or scientific facts.

Users must be able to enter and exit this mode.

## 5. Application Interface

Build a polished, modern, dark-themed survival dashboard.

### Design Direction

The interface should feel like a combination of:
- A survival command center.
- An intelligent AI assistant.
- An emergency management dashboard.

Visual direction:
- Dark charcoal or near-black background.
- Muted green or teal accents.
- Clear urgency indicators.
- Strong visual hierarchy.
- Readable typography.
- Minimal unnecessary decoration.

Avoid making the interface visually overwhelming.

### Main Dashboard

The dashboard should include:

1. Application branding: Survival Guardian.
2. A prominent situation input area.
3. A button to start an assessment.
4. A General Survival section.
5. An Apocalypse Mode entry point.
6. An Inventory section.
7. A Survival Knowledge Base section.
8. A current-session or situation summary where appropriate.

### Situation Workspace

After submitting a situation, display:

- Situation summary.
- Urgency classification.
- Identified threats.
- Missing information or follow-up questions.
- Prioritized action plan.
- Conversation interface for updates.

The user should be able to continue the conversation without starting a completely new assessment.

### Inventory Workspace

Display:
- Inventory categories.
- Recorded items.
- Quantities.
- Add, edit, and delete controls.

### Knowledge Base Workspace

Display:
- Available survival topics.
- Search or filtering.
- Individual knowledge entries.
- Source attribution.

## 6. AI Behavior and System Instructions

The AI should follow these principles:

1. Human safety always comes first.
2. Never fabricate emergency or medical information.
3. Never recommend unverified herbal remedies or dangerous treatments.
4. Encourage contacting local emergency services when appropriate.
5. Provide immediate protective actions before lengthy explanations in critical situations.
6. Ask only relevant questions.
7. Consider the user's available resources.
8. Maintain conversation context during the current session.
9. Reassess recommendations when circumstances change.
10. Clearly communicate uncertainty when information is incomplete.

The AI should distinguish between:
- Verified real-world emergency guidance.
- General preparedness recommendations.
- Fictional Apocalypse Mode scenarios.

Do not claim that the application replaces emergency professionals.

## 7. Technical Requirements

Before implementing anything:

1. Inspect the existing GitHub repository.
2. Understand the current project structure.
3. Identify the existing frontend and backend technologies.
4. Check whether an AI integration already exists.
5. Preserve the existing technology stack wherever possible.
6. Reuse existing components and dependencies.
7. Avoid unnecessary rewrites.

### Development Principles

- Keep the architecture simple.
- Avoid unnecessary dependencies.
- Never hardcode API keys or secrets.
- Use environment variables for credentials.
- Handle API failures gracefully.
- Include loading and error states.
- Validate user inputs.
- Persist inventory data locally.
- Preserve relevant conversation context during a session.
- Avoid building infrastructure that is unnecessary for the MVP.

If the AI service is unavailable, show a useful error state instead of crashing.

Do not simulate successful AI responses and present them as genuine AI-generated assessments.

## 8. Implementation Priorities

Build the application in phases.

### Phase 1 — Core MVP

These features are mandatory:

- [ ] Dashboard interface.
- [ ] Situation input.
- [ ] AI situation assessment.
- [ ] Urgency classification.
- [ ] Prioritized action plan.
- [ ] Follow-up conversation.

### Phase 2 — Adaptive Intelligence

- [ ] Maintain current-session context.
- [ ] Understand situation updates.
- [ ] Reassess urgency.
- [ ] Generate revised survival plans.
- [ ] Account for new threats and resources.

### Phase 3 — Additional Features

- [ ] Inventory manager.
- [ ] Inventory persistence.
- [ ] Survival knowledge base.
- [ ] Reliable source attribution.
- [ ] Apocalypse Mode.
- [ ] Mode switching.

If time is limited, prioritize completing Phase 1 properly before implementing additional features.

## 9. Evaluation and Testing Requirements

Feature completion is more important than the number of features.

Every implemented feature must work at runtime.

### Core Application Tests

- [ ] Application starts without errors.
- [ ] Dashboard loads correctly.
- [ ] User can enter a situation.
- [ ] Assessment is generated successfully.
- [ ] Urgency level is displayed.
- [ ] Action plan is displayed in the correct structure.
- [ ] User can send follow-up messages.
- [ ] AI retains relevant session context.
- [ ] Updated circumstances produce an updated plan.
- [ ] Loading states work.
- [ ] Error states work.

### Inventory Tests

- [ ] User can add an item.
- [ ] User can edit an item.
- [ ] User can delete an item.
- [ ] Inventory persists after refreshing the application.
- [ ] AI recommendations account for inventory when available.

### Knowledge Base Tests

- [ ] Knowledge topics are accessible.
- [ ] Content is readable.
- [ ] Sources are displayed.
- [ ] No unsupported medical claims are presented.

### Apocalypse Mode Tests

- [ ] User can enter Apocalypse Mode.
- [ ] AI responds appropriately to fictional scenarios.
- [ ] AI considers resources and threats.
- [ ] User can update circumstances.
- [ ] User can exit Apocalypse Mode.

### Runtime Validation

Do not consider a feature complete merely because its code has been written.

For every feature:
1. Implement it.
2. Run the application.
3. Test the actual user interaction.
4. Check for runtime errors.
5. Fix issues before moving forward.

No decorative buttons or non-functional controls.

## 10. Demo Scenario

The final demonstration should show the application's adaptive capabilities.

### Scenario: Zombie Outbreak

**Step 1:** Open Survival Guardian.

**Step 2:** Enter Apocalypse Mode.

**Step 3:** Submit:

"There has been a zombie outbreak. I am alone inside an office building. I have a backpack, two bottles of water, and a first-aid kit."

**Step 4:** Show:
- Situation assessment.
- Urgency classification.
- Identified threats.
- Prioritized survival plan.

**Step 5:** Open the inventory and add available supplies.

**Step 6:** Tell the AI:

"The main exit is blocked, and I can hear people outside."

**Step 7:** Demonstrate:
- Updated assessment.
- Reconsidered threats.
- Revised survival plan.

**Step 8:** Open the knowledge base and demonstrate its practical guidance.

The demonstration should prove that Survival Guardian is an adaptive survival companion, not just a chatbot with a survival-themed interface.

## 11. Final Definition of Done

The MVP is complete when:

- The application runs successfully.
- The core dashboard works.
- Users can submit emergency situations.
- The AI can assess situations.
- Urgency levels are displayed.
- Prioritized instructions are generated.
- Follow-up conversations retain context.
- Updated information changes the survival plan.
- All implemented features work at runtime.
- The interface is polished and usable.
- No critical runtime errors remain.

**Final Development Principle:**

Build fewer features properly rather than many features incompletely.

Prioritize working functionality, efficient AI credit usage, a clean interface, and a convincing live demonstration.
