/** Extra watch-outs that BHRF staff need to see at med time for high-risk psych and medical meds. */
export const HIGH_ALERT: Record<string, { label: string; watch: string }> = {
  CLOZAPINE: { label: "Clozapine", watch: "Report fever, sore throat or flu-like symptoms (low white cells), chest pain or racing heart, drooling, and no bowel movement for 2 days. Monthly blood work must be current." },
  LITHIUM: { label: "Lithium", watch: "Give with food and water. Report vomiting, diarrhea, shaky hands, unsteady walking, confusion or a lot of sweating in the heat. Don't give ibuprofen/naproxen without asking the prescriber." },
  MAT: { label: "Recovery medication (MAT)", watch: "Watch the full dose taken. For films/tablets under the tongue, stay until fully dissolved and check the mouth. Never give opioid pain medicine with naltrexone." },
  INSULIN: { label: "Insulin", watch: "Check blood sugar first. Signs of low sugar: shaky, sweaty, confused. Have juice ready." },
  ANTICOAG: { label: "Blood thinner", watch: "Watch for unusual bruising, bleeding gums, black stools or blood in urine. Report any fall." },
};
