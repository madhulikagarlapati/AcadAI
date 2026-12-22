import klhLogo from "../assets/klh-logo.jpg";

export default function KlhLogo({ size = "md", alt = "KLH University Logo" }) {
  return (
    <span className={`klh-logo-badge ${size}`}>
      <img src={klhLogo} alt={alt} />
    </span>
  );
}
