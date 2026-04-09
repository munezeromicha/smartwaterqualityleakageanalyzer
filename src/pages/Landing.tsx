import { Link } from 'react-router-dom';
import { Droplets, Shield, Activity, Brain, ArrowRight, BarChart3, Bell, ChevronDown, Wifi, Cpu, Gauge } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motion } from 'framer-motion';

const systemFlowSteps = [
  { icon: Gauge, label: 'Pipeline or Tank', desc: 'Water source' },
  { icon: Activity, label: 'Sensors', desc: 'pH, turbidity, flow' },
  { icon: Cpu, label: 'Microcontroller', desc: 'Processes data' },
  { icon: Wifi, label: 'USB Serial / Dashboard', desc: 'Live view' },
  { icon: Shield, label: 'Alerts & Valve', desc: 'Shut-off if needed' },
];

const features = [
  {
    icon: Activity,
    title: 'Real-Time Monitoring',
    desc: 'Track pH, turbidity, and flow rate with live sensor feeds from the Arduino serial stream.',
  },
  {
    icon: Shield,
    title: 'Leak Detection',
    desc: 'Automatically detect pipe bursts and trigger valve shut-off to prevent water loss.',
  },
  {
    icon: Brain,
    title: 'Future AI Module',
    desc: 'Reserved for a future ML module. The current build focuses on live sensor ingestion and alerting.',
  },
  {
    icon: BarChart3,
    title: 'Historical Analytics',
    desc: 'Visualize trends with interactive charts and export data for compliance reporting.',
  },
  {
    icon: Bell,
    title: 'Smart Alerts',
    desc: 'Instant notifications when parameters exceed safety thresholds.',
  },
  {
    icon: Droplets,
    title: 'Water Safety',
    desc: 'Ensure municipal water meets WHO and EPA standards with continuous analysis.',
  },
];

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.5 },
  }),
};

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-lg">
        <div className="container mx-auto flex items-center justify-between h-16 px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <Droplets className="h-7 w-7 text-primary" />
            <span className="text-lg font-bold gradient-text-water">AquaGuard</span>
          </Link>
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild>
              <Link to="/login">Sign In</Link>
            </Button>
            <Button asChild>
              <Link to="/login?tab=signup">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 gradient-water opacity-5" />
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-primary/10 blur-[120px]" />
        <div className="container mx-auto px-4 py-24 md:py-36 relative">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-3xl mx-auto text-center"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
              <Activity className="h-4 w-4" />
              Smart Water Monitoring Platform
            </div>
            <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight mb-6">
              <span className="gradient-text-water">Water Quality</span>
              <br />
              & Leakage Analyzer
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10">
              A real-time platform for municipal water safety monitoring, leak detection,
              and valve control using live Arduino sensor data.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="text-base px-8" asChild>
                <Link to="/login?tab=signup">
                  Start Monitoring <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="text-base px-8" asChild>
                <Link to="/documentation">View Documentation</Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 md:py-20 border-t border-border/50 bg-muted/30">
        <div className="container mx-auto px-4">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              How It <span className="gradient-text-water">Works</span>
            </h2>
            <p className="text-muted-foreground text-lg max-w-xl mx-auto">
              From pipeline to dashboard: sensors collect data, the system analyzes it, and you get alerts or automatic valve shut-off when needed.
            </p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex flex-wrap justify-center gap-4 md:gap-2 items-stretch"
          >
            {systemFlowSteps.map((step, i) => {
              const Icon = step.icon;
              return (
                <div key={step.label} className="flex items-center gap-2 md:flex-col md:min-w-[120px]">
                  <div className="glass-card rounded-xl p-4 flex items-center gap-3 md:flex-col md:text-center md:w-full">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm">{step.label}</div>
                      <div className="text-xs text-muted-foreground">{step.desc}</div>
                    </div>
                  </div>
                  {i < systemFlowSteps.length - 1 && (
                    <ChevronDown className="h-5 w-5 text-muted-foreground rotate-[-90deg] md:rotate-0 shrink-0" />
                  )}
                </div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 md:py-28 border-t border-border/50">
        <div className="container mx-auto px-4">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Everything You Need for{' '}
              <span className="gradient-text-water">Water Safety</span>
            </h2>
            <p className="text-muted-foreground text-lg max-w-xl mx-auto">
              A comprehensive suite of tools to monitor, analyze, and protect your water infrastructure.
            </p>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                custom={i}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
                className="glass-card rounded-xl p-6 hover:shadow-lg transition-shadow"
              >
                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                  <f.icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{f.title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 gradient-water">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-primary-foreground mb-4">
            Ready to Secure Your Water Supply?
          </h2>
          <p className="text-primary-foreground/80 text-lg max-w-xl mx-auto mb-8">
            Join municipalities using AquaGuard to ensure safe, clean water for their communities.
          </p>
          <Button size="lg" variant="secondary" className="text-base px-8" asChild>
            <Link to="/login?tab=signup">
              Get Started Free <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50 py-8">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            <Droplets className="h-4 w-4" />
            © 2026 AquaGuard. All rights reserved.
          </div>
          <div className="flex gap-6 text-sm text-muted-foreground">
            <Link to="/documentation" className="hover:text-foreground transition-colors">Documentation</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
