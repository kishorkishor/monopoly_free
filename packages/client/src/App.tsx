import { Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import LocalGamePage from "./pages/LocalGamePage";
import RoomPage from "./pages/RoomPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/play" element={<LocalGamePage />} />
      <Route path="/room/:code" element={<RoomPage />} />
    </Routes>
  );
}
