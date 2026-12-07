// Lecture d'un fichier de contacts .vcf (export de l'application Contacts du téléphone)
export function parseVcf(text) {
    const unfolded = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
    const out = [];
    unfolded.split(/BEGIN:VCARD/i).slice(1).forEach(card => {
        let name = "";
        const tels = [];
        card.split("\n").forEach(line => {
            const i = line.indexOf(":");
            if (i < 0) return;
            const key = line.slice(0, i).split(";")[0].toUpperCase();
            const value = line.slice(i + 1).trim();
            if (key === "FN" && value) name = value;
            else if (key === "N" && !name) name = value.split(";").filter(Boolean).reverse().join(" ").trim();
            else if (key === "TEL" && value) tels.push(value);
        });
        if (name || tels.length) out.push({ name: name || tels[0], tels });
    });
    return out;
}
