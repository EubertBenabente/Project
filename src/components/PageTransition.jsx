export default function PageTransition({
  active = true,
  animate = true,
  className = "",
  children,
}) {
  const classes = ["skwela-page-transition", className]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      data-active={active ? "true" : "false"}
      data-animate={animate ? "true" : "false"}
      hidden={!active}
    >
      {children}
    </div>
  );
}
