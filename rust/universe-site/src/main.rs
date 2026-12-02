use std::{fs, io, path::PathBuf};
fn main() -> io::Result<()> {
    let out = PathBuf::from(std::env::args_os().nth(1).unwrap_or_else(|| "dist-rust".into()));
    fs::create_dir_all(&out)?;
    fs::write(out.join("index.html"), include_str!("index.html"))?;
    fs::write(out.join("worker.js"), include_str!("worker.js"))?;
    Ok(())
}
