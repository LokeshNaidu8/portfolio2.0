import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #22D3EE 0%, #F59E0B 52%, #EC4899 100%)",
          borderRadius: 42,
          padding: 7,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 36,
            background: "linear-gradient(135deg, #11182B 0%, #090D18 55%, #05070E 100%)",
            position: "relative",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: 10,
              fontFamily: "sans-serif",
              fontWeight: 800,
              fontSize: 104,
              lineHeight: 1,
              color: "#F8FAFC",
              letterSpacing: "-0.04em",
            }}
          >
            <span>L</span>
            <div
              style={{
                width: 26,
                height: 26,
                borderRadius: 999,
                marginBottom: 12,
                background: "linear-gradient(135deg, #22D3EE 0%, #F59E0B 55%, #EC4899 100%)",
              }}
            />
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
