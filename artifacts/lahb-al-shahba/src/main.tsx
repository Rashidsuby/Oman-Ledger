import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { LanguageProvider } from "./lib/language";

createRoot(document.getElementById("root")!).render(<LanguageProvider><App /></LanguageProvider>);
