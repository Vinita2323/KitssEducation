import React from "react";
import { Link } from "react-router-dom";

export const ResultAdBanner = ({ src, alt, to, external = false }) => {
  const cls = "no-print block overflow-hidden rounded-md shadow-xs";
  const img = <img src={src} alt={alt} className="block w-full h-auto" />;
  if (external && to) {
    return (
      <a href={to} target="_blank" rel="noopener noreferrer" className={cls}>
        {img}
      </a>
    );
  }
  return (
    <Link to={to || '/books'} className={cls}>
      {img}
    </Link>
  );
};
