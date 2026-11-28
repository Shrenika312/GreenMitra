const plantsData = [
  { name:"Tulsi", scientific:"Ocimum sanctum", category:"Ayurveda", uses:"Boosts immunity", image:"assets/tulasi.avif" },
  { name:"Neem", scientific:"Azadirachta indica", category:"Ayurveda", uses:"Purifies blood", image:"assets/neem.webp" },
  { name:"Aloe Vera", scientific:"Aloe barbadensis", category:"Ayurveda", uses:"Skin healing", image:"assets/aloevera.jpg" },
  { name:"Ashwagandha", scientific:"Withania somnifera", category:"Ayurveda", uses:"Reduces stress", image:"assets/ashwagandha.webp" },
  { name:"Brahmi", scientific:"Bacopa monnieri", category:"Ayurveda", uses:"Improves memory", image:"assets/brahmi.webp" },
  { name:"Giloy", scientific:"Tinospora cordifolia", category:"Ayurveda", uses:"Boosts immunity", image:"assets/giloy.webp" },
  { name:"Shatavari", scientific:"Asparagus racemosus", category:"Ayurveda", uses:"Women's health", image:"https://source.unsplash.com/400x300/?plant" },
  { name:"Turmeric", scientific:"Curcuma longa", category:"Ayurveda", uses:"Anti-inflammatory", image:"https://source.unsplash.com/400x300/?turmeric" },
  { name:"Ginger", scientific:"Zingiber officinale", category:"Ayurveda", uses:"Digestion", image:"https://source.unsplash.com/400x300/?ginger" },
  { name:"Peppermint", scientific:"Mentha piperita", category:"Yoga", uses:"Relieves stress", image:"https://source.unsplash.com/400x300/?mint" },

  // 🔥 AUTO-GENERATE MORE
];

// 🔥 GENERATE UPTO 100 PLANTS
for (let i = 11; i <= 100; i++) {
  plantsData.push({
    name: "Herbal Plant " + i,
    scientific: "Plantus " + i,
    category: ["Ayurveda","Yoga","Unani","Siddha","Homeopathy"][i % 5],
    uses: "Medicinal uses for health improvement",
    image: `https://source.unsplash.com/400x300/?medicinal,plant&sig=${i}`
  });
}