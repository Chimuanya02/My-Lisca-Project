
import {
  Eye,
  Users,
  ChartNoAxesCombined,
  FileText,
  FolderKanban,
  PenLine,
  
  Sparkles,
  ArrowUpRight,
} from "lucide-react";

import { Link } from "react-router-dom";

const metrics = [
  {
    title: "Impressions",
    value: "—",
    description: "Awaiting LinkedIn connection",
    icon: Eye,
    color: "blue",
  },
  {
    title: "Followers",
    value: "—",
    description: "Awaiting LinkedIn connection",
    icon: Users,
    color: "violet",
  },
  {
    title: "Engagement rate",
    value: "—",
    description: "Awaiting analytics data",
    icon: ChartNoAxesCombined,
    color: "green",
  },
  {
    title: "Published posts",
    value: "0",
    description: "Tracked by LISCA",
    icon: FileText,
    color: "orange",
  },
];

export default function Dashboard() {
  return (
    <div className="dashboard-page">

      {/* Welcome section */}
      <section className="dashboard-welcome">

        <div>
          <span className="eyebrow">
            WORKSPACE OVERVIEW
          </span>

          <h1>Welcome to LISCA.</h1>

          <p>
            Your personal command centre for LinkedIn
            content, growth and project intelligence.
          </p>
        </div>

        <Link to="/content" className="primary-button">
          <PenLine size={17} />
          Create content
        </Link>

      </section>

      {/* Metrics */}
      <section className="metrics-grid">

        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <article
              className="metric-card"
              key={metric.title}
            >
              <div className="metric-card-top">

                <span>{metric.title}</span>

                <div className={`metric-icon ${metric.color}`}>
                  <Icon size={20} />
                </div>

              </div>

              <h2>{metric.value}</h2>

              <p>{metric.description}</p>

            </article>
          );
        })}

      </section>

      {/* Main dashboard content */}
      <section className="dashboard-content-grid">

        {/* Performance overview */}
        <article className="dashboard-card performance-card">

          <div className="card-heading">

            <div>
              <h3>Performance overview</h3>

              <p>
                Monitor your LinkedIn growth over time.
              </p>
            </div>

            <Link to="/analytics" className="text-link">
              View analytics
              <ArrowUpRight size={16} />
            </Link>

          </div>

          <div className="empty-chart-state">

            <div className="empty-state-icon">
              <ChartNoAxesCombined size={28} />
            </div>

            <h4>Your analytics will appear here</h4>

            <p>
              Connect your LinkedIn account or import
              your analytics data to start tracking
              impressions, engagement and follower growth.
            </p>

            <Link to="/analytics" className="secondary-button">
              Explore analytics
            </Link>

          </div>

        </article>

        {/* Getting started */}
        <article className="dashboard-card getting-started-card">

          <div className="card-heading">
            <div>
              <h3>Get started with LISCA</h3>

              <p>
                Set up your workspace and start creating.
              </p>
            </div>

            <Sparkles size={21} className="sparkle-icon" />
          </div>

          <div className="getting-started-list">

            <Link to="/projects" className="getting-started-item">

              <div className="task-icon blue">
                <FolderKanban size={19} />
              </div>

              <div>
                <strong>Create a project</strong>
                <span>Organise your files and knowledge.</span>
              </div>

              <ArrowUpRight size={17} />

            </Link>

            <Link to="/content" className="getting-started-item">

              <div className="task-icon violet">
                <PenLine size={19} />
              </div>

              <div>
                <strong>Write your first post</strong>
                <span>Create content with or without AI.</span>
              </div>

              <ArrowUpRight size={17} />

            </Link>

            <Link to="/analytics" className="getting-started-item">


              <div className="task-icon green">
  <Users size={19} />
</div>

              <div>
                <strong>Explore analytics</strong>
                <span>Prepare to monitor your growth.</span>
              </div>

              <ArrowUpRight size={17} />

            </Link>

          </div>

        </article>

      </section>

      {/* AI information */}
      <section className="lisca-ai-banner">

        <div className="ai-banner-icon">
          <Sparkles size={24} />
        </div>

        <div className="ai-banner-copy">
          <span>YOUR INTELLIGENT ASSISTANT</span>

          <h3>Meet LISCA AI</h3>

          <p>
            Your AI assistant will help you analyse
            projects, develop content ideas and improve
            your LinkedIn growth strategy.
          </p>
        </div>

        <Link to="/assistant" className="ai-banner-link">
          Open AI Assistant
          <ArrowUpRight size={17} />
        </Link>

      </section>

    </div>
  );
}
