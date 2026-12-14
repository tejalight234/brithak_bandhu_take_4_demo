# 🏗️ Brithak Bandhu

### Building a more transparent, accountable, and connected construction workforce ecosystem.

**Brithak Bandhu** is an AI-assisted construction workforce management platform designed to bridge the gap between builders, contractors, and daily-wage workers.

The platform aims to digitize workforce coordination, improve attendance transparency, simplify wage tracking, and provide intelligent operational assistance through **Agnes AI**.

---

## 🌟 Key Features

### 1. Multi-Role Dashboard System

Dedicated workspaces for different stakeholders in the construction ecosystem.

- **Builder Dashboard:** Manage construction projects, sites, contractors, workforce, attendance, and payments.
- **Contractor Dashboard:** Coordinate workers, monitor assigned sites, and manage workforce activities.
- **Worker Dashboard:** Access attendance information, wage records, and payment updates.

### 2. Agnes AI — Intelligent Site Assistant

Agnes AI is the platform's intelligent assistance and monitoring layer.

Its intended capabilities include:

- **Attendance Intelligence:** Assist with reviewing attendance records and identifying possible discrepancies.
- **Document Intelligence:** Analyze submitted documents and identify inconsistencies.
- **Site Analysis:** Review site observations and flag unusual patterns for investigation.
- **Dispute Assistance:** Help organize attendance and wage-related disputes for human review.
- **Worker Assistance:** Provide conversational support and help workers communicate issues.
- **Anomaly Detection:** Surface suspicious or inconsistent records without making unilateral decisions.

Agnes AI is designed to support human decision-making, not replace it.

### 3. Workforce & Attendance Management

- Create and manage construction sites.
- Organize workers by contractor and trade.
- Maintain attendance records.
- Support daily-wage workforce check-ins.
- Monitor workforce availability and attendance summaries.
- Identify records requiring further verification.

### 4. Wage & Payment Transparency

- Maintain agreed wage information.
- Track payment status.
- Support payment confirmation workflows.
- Provide visibility into pending confirmations and discrepancies.
- Maintain records that help reduce misunderstandings between workers and payers.

### 5. Interactive Dashboards & Analytics

The dashboard experience is designed to provide operational visibility through:

- Workforce statistics.
- Attendance analytics.
- Site-level activity monitoring.
- Wage and payment summaries.
- Contractor and worker insights.
- Agnes AI alerts and activity monitoring.

---

## 🧠 Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Node.js, Express, TypeScript |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| Styling | Tailwind CSS |
| Animations | Motion |
| Icons | Lucide React |
| AI Integration | Agnes AI / AI service integrations |
| Additional Integrations | Razorpay SDK |

*The active integrations and implementation status may vary across development branches.*

---

## 🚀 Getting Started

### Prerequisites

Ensure that you have the following installed:

- Node.js (LTS recommended)
- npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/tejalight234/brithak_bandhu_take_4_demo.git
```

### 2. Navigate to the Project

```bash
cd brithak_bandhu_take_4_demo
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root.

Add the environment variables required by the application.

Depending on the enabled integrations, these may include:

- Firebase configuration
- Agnes AI API credentials
- Other external service credentials

**Important:** Refer to the application's configuration files for the exact variable names. Never commit API keys, private credentials, or service-account files to GitHub.

### 5. Start the Development Server

```bash
npm run dev
```

### 6. Build for Production

```bash
npm run build
```

### 7. Run TypeScript Checks

```bash
npm run lint
```

---

## 🔐 Security & Responsible AI

Brithak Bandhu handles workflows involving workforce, attendance, and wage information. Security and accountability are important considerations.

- Firebase Authentication is used for user authentication.
- Firestore Security Rules should enforce appropriate data access.
- Sensitive operations should be validated and authorized on the backend.
- API credentials must remain server-side.
- AI-generated alerts should be reviewed by authorized personnel.
- Wage disputes and attendance discrepancies should remain subject to human review.
- Demonstration environments should use fictional sample data.

---

## 🎯 Vision

The construction industry relies heavily on fragmented communication, manual attendance records, and informal wage tracking.

Brithak Bandhu aims to make these processes more transparent and accessible by combining:

- Workforce management
- Digital attendance records
- Wage and payment visibility
- AI-assisted operational intelligence
- Accessible worker support

Our goal is to build a more connected construction ecosystem where builders, contractors, and workers can operate with greater transparency and accountability.

---

## 📌 Project Status

**Brithak Bandhu is an actively evolving development project.**

The repository may contain experimental features, demonstration workflows, and integrations under development. Not every feature described above should be assumed to be production-ready.

---

## 👥 Contributors

Built as a collaborative project with the aim of applying AI and modern web technologies to real-world challenges in the construction industry.

---

**Brithak Bandhu — Building Trust, One Site at a Time.**
