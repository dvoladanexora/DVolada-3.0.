import sharp from 'sharp';
for(const role of ['customer','restaurant','courier','control']){
 await sharp('public/branding/v1.0.2/'+role+'-logo.png').webp({lossless:true,effort:6}).toFile('public/branding/v1.0.2/'+role+'-logo.webp');
}
