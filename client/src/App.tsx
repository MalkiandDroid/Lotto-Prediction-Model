import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import Predictions from "@/pages/Predictions";
import Draws from "@/pages/Draws";
import MutationLab from "@/pages/MutationLab";
import Evaluation from "@/pages/Evaluation";
import Methodology from "@/pages/Methodology";
import { AppShell } from "@/components/AppShell";

function Router() {
  return (
    <AppShell>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/predictions" component={Predictions} />
        <Route path="/draws" component={Draws} />
        <Route path="/mutation-lab" component={MutationLab} />
        <Route path="/evaluation" component={Evaluation} />
        <Route path="/methodology" component={Methodology} />
        <Route component={NotFound} />
      </Switch>
    </AppShell>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
