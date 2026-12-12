import { Toaster } from "react-hot-toast";
import Routers from "./routers/Routers";
const App = () => {
  return (
    <div>
      <Toaster position="top-right" />
      <Routers />
    </div>
  );
};

export default App;
