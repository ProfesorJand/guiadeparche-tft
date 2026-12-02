import { versionTFT, swapVersionTFT, setNumberPBE, setNumberLatest } from "@stores/dataTFT.js";
import { useStore } from "@nanostores/react";
import "./SelectVersion.css"; // Archivo CSS externo

const SelectVersion = () => {
  const currentVersion = useStore(versionTFT);

  // Si Latest y PBE apuntan al mismo Set, no mostrar botones duplicados
  if (String(setNumberPBE) === String(setNumberLatest)) {
    return null;
  }

  return (
    <div className="button-container">
      <button
        className={`btn ${currentVersion === "pbe" ? "active" : ""}`}
        onClick={() => swapVersionTFT("pbe")}
      >
        {`Set ${setNumberPBE}`}
      </button>
      <button
        className={`btn ${currentVersion !== "pbe" ? "active" : ""}`}
        onClick={() => swapVersionTFT("latest")}
      >
        {`Set ${setNumberLatest}`}
      </button>
    </div>
  );
};

export default SelectVersion;